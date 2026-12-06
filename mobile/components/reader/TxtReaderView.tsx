/**
 * Lirune Reader Mobile — Virtualized & Chunked TXT Reader
 *
 * Large TXT files are NEVER loaded into the JS heap in full. On open the reader
 * builds a byte-offset index by streaming the file in fixed-size windows and
 * discarding the decoded text, then only the window covering the visible chunk
 * is held in memory. A 25 MB book costs a few kilobytes of resident text plus a
 * small array of integer offsets.
 */

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  PanResponder,
  GestureResponderEvent,
  useWindowDimensions,
} from 'react-native';
import { Book, ReaderSettings, SearchResult } from '@/models/Book';
import { fileStorage } from '@/services/storage/FileStorage';
import {
  appendChunkCuts,
  byteLengthOf,
  chunkIndexForByteOffset,
  stripTrailingPartialChar,
} from '@/services/txt/chunkIndex';
import { READER_THEMES, isDarkReaderTheme } from '@/theme/Colors';
import { getNativeFontFamily } from '@/theme/Typography';
import { useScrollViewAutoScroll, type ScrollViewMetrics } from '@/hooks/useAutoScroll';
import type { AutoScrollCommand, AutoScrollWebViewEvent } from '@/services/reader/autoScroll';
import { logger } from '@/utils/logger';

const TAG = 'TxtReaderView';
/** How much of the file we pull into memory at a time while indexing/reading. */
const WINDOW_BYTES = 128 * 1024;
const MAX_SEARCH_RESULTS = 50;
/** Vertical movement (px) beyond which a touch is a scroll, not a page turn. */
const TAP_SLOP = 12;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** The subset of PanResponder's gesture state this reader needs. */
interface TapGesture {
  dx: number;
  dy: number;
}

interface TxtReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange: (percent: number, cfi?: string, chapter?: string) => void;
  targetCfi?: string | null;
  searchQuery?: string;
  onSearchResults?: (results: SearchResult[]) => void;
  onContentTextChange?: (text: string) => void;
  autoScroll?: AutoScrollCommand | null;
  onAutoScrollEvent?: (event: AutoScrollWebViewEvent) => void;
  onAutoScrollReady?: (ready: boolean) => void;
}

export function TxtReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
  targetCfi,
  searchQuery,
  onSearchResults,
  onContentTextChange,
  autoScroll,
  onAutoScrollEvent,
  onAutoScrollReady,
}: TxtReaderViewProps) {
  const [chunkOffsets, setChunkOffsets] = useState<number[]>([]);
  const [currentChunkIndex, setCurrentChunkIndex] = useState<number>(0);
  const [chunkText, setChunkText] = useState<string>('');
  useEffect(() => {
    if (chunkText) onContentTextChange?.(chunkText);
  }, [chunkText, onContentTextChange]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollMetricsRef = useRef<ScrollViewMetrics>({ scrollY: 0, contentHeight: 0, viewportHeight: 0 });
  const offsetsRef = useRef<number[]>([]);
  const fileSizeRef = useRef<number>(0);
  const isMountedRef = useRef(true);
  const reportScrollReadiness = useCallback(() => {
    const metrics = scrollMetricsRef.current;
    onAutoScrollReady?.(
      metrics.viewportHeight > 0 && metrics.contentHeight > metrics.viewportHeight + 1
    );
  }, [onAutoScrollReady]);

  const palette = READER_THEMES[settings.theme] || READER_THEMES.night;
  const bookPath = book.filePath || book.uri || '';

  // 1. Build the chunk index by streaming the file. Text is read in windows and
  //    thrown away; only byte offsets survive.
  useEffect(() => {
    isMountedRef.current = true;
    let cancelled = false;

    async function buildIndex() {
      setIsLoading(true);
      setError(null);
      // Hoisted so the "choose the starting chunk" step below, which runs
      // outside the try/catch, can see them.
      const offsets: number[] = [0];
      let size = 0;
      try {
        size = await fileStorage.getFileSize(bookPath);
        if (cancelled || !isMountedRef.current) return;

        if (!size) {
          // Empty or unreadable file — still surface something rather than hang.
          offsetsRef.current = [0];
          fileSizeRef.current = 0;
          if (!cancelled) {
            setChunkOffsets([0]);
            setChunkText('');
            setIsLoading(false);
          }
          return;
        }

        let bytePos = 0;
        let windows = 0;

        while (bytePos < size) {
          if (cancelled || !isMountedRef.current) return;

          const window = stripTrailingPartialChar(
            await fileStorage.readRangeAsString(
              bookPath,
              bytePos,
              WINDOW_BYTES
            )
          );
          if (!window) break;

          // Re-encoding the cleaned window gives the exact byte length, because
          // `bytePos` is always on a character boundary. This is what keeps us
          // from ever splitting a multi-byte character (CJK, emoji) across chunks.
          const windowBytes = byteLengthOf(window);
          const windowEnd = bytePos + windowBytes;

          appendChunkCuts(window, bytePos, offsets);

          bytePos = windowEnd;
          // Give the JS thread a chance to breathe between windows so the
          // progress spinner and back button stay responsive on huge files.
          if (++windows % 4 === 0) await yieldToEventLoop();
        }

        // Drop a trailing offset that points at/after EOF; it would be an
        // empty final chunk.
        while (offsets.length > 1 && offsets[offsets.length - 1] >= size) {
          offsets.pop();
        }

        if (cancelled || !isMountedRef.current) return;

        offsetsRef.current = offsets;
        fileSizeRef.current = size;
        setChunkOffsets(offsets);
      } catch (err) {
        logger.error(TAG, `Failed to index TXT: ${bookPath}`, err);
        if (!cancelled && isMountedRef.current) {
          setError('Unable to load text content.');
          setIsLoading(false);
        }
        return;
      }

      // 2. Decide the starting chunk, then let the loader effect read the text.
      let start = 0;
      if (targetCfi && targetCfi.startsWith('chunk:')) {
        const idx = parseInt(targetCfi.replace('chunk:', ''), 10);
        if (!isNaN(idx) && idx >= 0 && idx < offsets.length) {
          start = idx;
        }
      } else if (book.progress && book.progress > 0) {
        const wanted = (book.progress / 100) * size;
        start = chunkIndexForByteOffset(offsets, wanted);
        if (start < 0) start = 0;
      }

      if (!cancelled && isMountedRef.current) {
        setCurrentChunkIndex(start);
        setIsLoading(false);
      }
    }

    buildIndex();
    return () => {
      cancelled = true;
      isMountedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Intentionally runs only when filePath changes to stream index
  }, [book.filePath, book.uri]);

  // Restore explicitly requested position (TOC/bookmark jumps) after indexing.
  useEffect(() => {
    if (chunkOffsets.length === 0) return;
    if (!targetCfi || !targetCfi.startsWith('chunk:')) return;
    const idx = parseInt(targetCfi.replace('chunk:', ''), 10);
    if (!isNaN(idx) && idx >= 0 && idx < chunkOffsets.length) {
      setCurrentChunkIndex((prev) => (prev === idx ? prev : idx));
    }
  }, [chunkOffsets.length, targetCfi]);

  // 3. Read ONLY the window for the visible chunk.
  useEffect(() => {
    const offsets = offsetsRef.current;
    if (offsets.length === 0) return;

    let cancelled = false;
    async function readChunk() {
      try {
        const start = offsets[currentChunkIndex];
        const end =
          currentChunkIndex + 1 < offsets.length
            ? offsets[currentChunkIndex + 1]
            : fileSizeRef.current;
        const text = await fileStorage.readRangeAsString(
          bookPath,
          start,
          Math.max(0, end - start)
        );
        if (!cancelled && isMountedRef.current) {
          setChunkText(text.replace(/\uFFFD+$/, ''));
        }
      } catch (err) {
        logger.error(TAG, `Failed to read chunk ${currentChunkIndex}`, err);
        if (!cancelled && isMountedRef.current) setChunkText('');
      }
    }

    readChunk();
    return () => {
      cancelled = true;
    };
  }, [currentChunkIndex, chunkOffsets, book.filePath, book.uri]);

  // 4. Report progress from the byte offset, so it is accurate for any file size.
  useEffect(() => {
    const offsets = offsetsRef.current;
    if (offsets.length === 0) return;

    const size = fileSizeRef.current;
    const endOffset =
      currentChunkIndex + 1 < offsets.length
        ? offsets[currentChunkIndex + 1]
        : size;
    const percent = size > 0 ? Math.min(100, Math.round((endOffset / size) * 100)) : 0;
    onProgressChange(
      percent,
      `chunk:${currentChunkIndex}`,
      `Section ${currentChunkIndex + 1} of ${offsets.length}`
    );
  }, [currentChunkIndex, chunkOffsets, onProgressChange]);

  // 5. Streaming in-book search. Scans window by window and yields, so a
  //    multi-megabyte file never blocks the UI and is never fully resident.
  useEffect(() => {
    if (!searchQuery || !onSearchResults) return;

    let cancelled = false;
    const offsets = offsetsRef.current;
    const size = fileSizeRef.current;
    // Snapshot into locals so the async body does not depend on prop narrowing.
    const query = searchQuery;
    const report = onSearchResults;

    async function runSearch() {
      const needle = query.toLowerCase();
      if (!needle) {
        report([]);
        return;
      }

      const results: SearchResult[] = [];
      let bytePos = 0;
      let carry = '';

      while (bytePos < size && results.length < MAX_SEARCH_RESULTS) {
        if (cancelled) return;

        const window = await fileStorage.readRangeAsString(
          bookPath,
          bytePos,
          WINDOW_BYTES
        );
        if (!window) break;

        const windowBytes = byteLengthOf(window);
        const haystack = (carry + window).toLowerCase();

        let from = 0;
        for (;;) {
          const idx = haystack.indexOf(needle, from);
          if (idx === -1) break;

          const excerptStart = Math.max(0, idx - 40);
          const excerptEnd = Math.min(haystack.length, idx + needle.length + 60);
          const excerpt =
            (excerptStart > 0 ? '...' : '') +
            haystack
              .slice(excerptStart, excerptEnd)
              .replace(/\s+/g, ' ') +
            (excerptEnd < haystack.length ? '...' : '');

          // Character index within the haystack -> byte offset in the file.
          const byteOffset =
            bytePos + byteLengthOf(haystack.slice(0, idx));
          const chunkIdx = chunkIndexForByteOffset(offsets, byteOffset);

          results.push({
            cfi: `chunk:${chunkIdx}`,
            excerpt,
            label: `Match at Section ${chunkIdx + 1}`,
          });

          if (results.length >= MAX_SEARCH_RESULTS) break;
          from = idx + Math.max(1, needle.length);
        }

        // Carry the tail so matches spanning a window boundary are still found.
        carry = haystack.slice(Math.max(0, haystack.length - needle.length - 1));
        bytePos += windowBytes;
        await yieldToEventLoop();
      }

      if (!cancelled) report(results);
    }

    runSearch();
    return () => {
      cancelled = true;
    };
  }, [searchQuery, chunkOffsets, book.filePath, book.uri, onSearchResults]);

  const goToChunk = useCallback(
    (index: number) => {
      const total = offsetsRef.current.length;
      if (index < 0 || index >= total) return;
      setCurrentChunkIndex(index);
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    },
    []
  );

  // Tap zones: left 25% prev, right 25% next, centre toggles controls.
  // A PanResponder is used instead of TouchableWithoutFeedback so that dragging
  // to scroll a chunk is no longer mistaken for a page turn.
  const onPrevRef = useRef<() => void>(() => {});
  const onNextRef = useRef<() => void>(() => {});
  const onToggleControlsRef = useRef<() => void>(() => {});
  // Measured, so the tap zones follow a rotation instead of the launch width.
  const { width: windowWidth } = useWindowDimensions();

  useEffect(() => {
    onPrevRef.current = () => goToChunk(currentChunkIndex - 1);
    onNextRef.current = () => goToChunk(currentChunkIndex + 1);
    onToggleControlsRef.current = onToggleControls;
  }, [currentChunkIndex, goToChunk, onToggleControls]);

  const handleRelease = useCallback(
    (e: GestureResponderEvent, g: TapGesture) => {
      if (Math.abs(g.dy) > TAP_SLOP || Math.abs(g.dx) > TAP_SLOP) return;
      const width = windowWidth;
      const ratio = e.nativeEvent.locationX / Math.max(1, width);
      if (ratio < 0.25) {
        onPrevRef.current();
      } else if (ratio > 0.75) {
        onNextRef.current();
      } else {
        onToggleControlsRef.current();
      }
    },
    [windowWidth]
  );

  const handleReachChunkEnd = useCallback(() => {
    if (currentChunkIndex + 1 < offsetsRef.current.length) {
      goToChunk(currentChunkIndex + 1);
      scrollMetricsRef.current.scrollY = 0;
      return true;
    }
    return false;
  }, [currentChunkIndex, goToChunk]);

  useScrollViewAutoScroll(
    scrollViewRef,
    autoScroll,
    scrollMetricsRef,
    onAutoScrollEvent,
    handleReachChunkEnd
  );

  const panHandlers = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > TAP_SLOP,
        onPanResponderRelease: handleRelease,
      }).panHandlers,
    [handleRelease]
  );

  const isThemeDark = isDarkReaderTheme(settings.theme);
  const cardBg = palette.surface || palette.bg;
  const cardBorder = isThemeDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';

  const paragraphs = useMemo(() => {
    if (!chunkText) return ['No text found in this section.'];
    let paras = chunkText.split(/\r?\n\r?\n/);
    if (paras.length <= 1 && chunkText.includes('\n')) {
      paras = chunkText.split(/\r?\n/);
    }
    return paras.filter((p) => p.length > 0);
  }, [chunkText]);

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="small" color={palette.link} />
        <Text style={[styles.loadingText, { color: palette.muted }]}>
          Opening book...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <Text style={{ color: palette.text }}>{error}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <View style={styles.scrollView} {...panHandlers}>
        <ScrollView
          ref={scrollViewRef}
          onLayout={(e) => {
            scrollMetricsRef.current.viewportHeight = e.nativeEvent.layout.height;
            reportScrollReadiness();
          }}
          onContentSizeChange={(_w, height) => {
            scrollMetricsRef.current.contentHeight = height;
            reportScrollReadiness();
          }}
          onScroll={(e) => {
            scrollMetricsRef.current.scrollY = e.nativeEvent.contentOffset.y;
          }}
          onScrollBeginDrag={() => {
            if (autoScroll?.status === 'running') {
              onAutoScrollEvent?.({ type: 'autoScrollState', status: 'paused', reason: 'Paused on manual scroll' });
            }
          }}
          scrollEventThrottle={32}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: Math.max(12, settings.margin) },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.docPageCard,
              {
                backgroundColor: cardBg,
                borderColor: cardBorder,
              },
            ]}
          >
            {paragraphs.map((para, i) => (
              <Text
                key={i}
                style={[
                  styles.bodyText,
                  {
                    color: palette.text,
                    fontSize: settings.fontSize,
                    lineHeight: Math.round(settings.fontSize * settings.lineHeight),
                    textAlign: settings.alignment,
                    fontFamily: getNativeFontFamily(settings.fontFamily),
                    marginBottom:
                      i === paragraphs.length - 1
                        ? 0
                        : Math.round(settings.fontSize * (settings.paragraphSpacing || 1.0)),
                  },
                ]}
              >
                {para}
              </Text>
            ))}
            {chunkOffsets.length > 0 && (
              <View style={styles.pageCardFooter}>
                <Text style={[styles.pageFooterText, { color: palette.muted }]}>
                  {`Page ${currentChunkIndex + 1} of ${chunkOffsets.length}`}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 28,
  },
  docPageCard: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderRadius: 6,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  bodyText: {
    letterSpacing: 0.2,
  },
  pageCardFooter: {
    marginTop: 24,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128, 128, 128, 0.2)',
    alignItems: 'center',
  },
  pageFooterText: {
    fontSize: 12,
    letterSpacing: 0.3,
  },
});
