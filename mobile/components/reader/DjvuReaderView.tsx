/**
 * Lirune Reader Mobile — DjVu Reader View Component
 * Renders DjVu pages and text layers in continuous vertical scroll view.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { toFileUri } from '@/services/storage/FileStorage';
import { Book, ReaderSettings, TOCItem, SearchResult } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { DjvuParser, DjvuPage } from '@/services/djvu/DjvuParser';
import { SELECTION_WATCHER_JS, SelectionPayload } from '@/services/reader/selectionBridge';
import { READER_WEBVIEW_PROPS, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import { sanitizeHtml } from '@/services/security/sanitizeHtml';
import { logger } from '@/utils/logger';
import { subscribePageNavigation } from '@/services/reader/pageNavigationBus';
import { resolveTapZoneAction } from '@/services/reader/tapZones';

const TAG = 'DjvuReaderView';

interface DjvuReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange: (percent: number, cfi?: string, chapter?: string) => void;
  onTOCLoaded?: (toc: TOCItem[]) => void;
  targetCfi?: string;
  onSearchResults?: (results: SearchResult[]) => void;
  onSelectionChange?: (payload: SelectionPayload) => void;
  onContentTextChange?: (text: string) => void;
  searchQuery?: string;
}

export function DjvuReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
  onTOCLoaded,
  targetCfi,
  onSearchResults,
  onSelectionChange,
  onContentTextChange,
  searchQuery,
}: DjvuReaderViewProps) {
  const [pages, setPages] = useState<DjvuPage[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  useEffect(() => {
    const text = pages[currentPage]?.text;
    if (text) onContentTextChange?.(text);
  }, [pages, currentPage, onContentTextChange]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const webViewRef = useRef<WebView>(null);

  const palette = READER_THEMES[settings.theme] || READER_THEMES.sepia;

  useEffect(() => {
    let active = true;
    async function loadDjvu() {
      setIsLoading(true);
      setError(null);
      try {
        const filePath = toFileUri(book.filePath || book.uri || '');
        const base64 = await FileSystem.readAsStringAsync(filePath, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const binaryString = atob(base64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        const parsed = DjvuParser.parse(bytes);
        if (!active) return;

        setPages(parsed.pages);
        setIsLoading(false);

        if (onTOCLoaded) {
          const toc: TOCItem[] = parsed.pages.map((p, i) => ({
            id: `p_${i}`,
            label: `Page ${i + 1}`,
            href: `page:${i + 1}`,
            depth: 0,
          }));
          onTOCLoaded(toc);
        }
      } catch (err: any) {
        logger.error(TAG, 'Failed to parse DjVu file', err);
        if (active) {
          setError(err?.message || 'Could not parse DjVu document.');
          setIsLoading(false);
        }
      }
    }

    loadDjvu();
    return () => {
      active = false;
    };
  }, [book.filePath, book.uri, onTOCLoaded]);

  const handleMessage = useCallback(
    (e: WebViewMessageEvent) => {
      try {
        const data = JSON.parse(e.nativeEvent.data);
        if (data.type === 'toggleControls') {
          onToggleControls();
        } else if (data.type === 'tap') {
          const action = resolveTapZoneAction(Number(data.xRatio) || 0.5, 1, {
            enabled: settings.tapZonesEnabled,
            swapped: settings.tapZonesSwapped,
            widthPercent: settings.tapZoneWidthPercent,
            isScrolledFlow: settings.flow === 'scrolled',
          });
          if (action === 'prev' || action === 'next') {
            const sign = action === 'next' ? 1 : -1;
            webViewRef.current?.injectJavaScript(
              `(function(){var h=Math.max(120,Math.round((window.innerHeight||600)*0.85));window.scrollBy({top:${sign}*h,behavior:'smooth'});})();true;`
            );
          } else {
            onToggleControls();
          }
        } else if (data.type === 'pageChange' || data.type === 'pageTurn') {
          const p = Math.max(0, Math.min(pages.length - 1, Number(data.page) || 0));
          setCurrentPage(p);
          const percent = pages.length > 0 ? Math.round(((p + 1) / pages.length) * 100) : 0;
          onProgressChange(percent, `page:${p + 1}`, `Page ${p + 1} of ${pages.length}`);
        } else if (data.type === 'selection' && onSelectionChange) {
          onSelectionChange(data.payload);
        }
      } catch {
        // Ignore non-json
      }
    },
    [onToggleControls, onProgressChange, onSelectionChange, pages.length, settings.flow, settings.tapZonesEnabled, settings.tapZonesSwapped, settings.tapZoneWidthPercent]
  );

  useEffect(() => {
    return subscribePageNavigation((cmd) => {
      if (cmd.bookId !== book.id) return;
      const sign = cmd.direction === 'next' ? 1 : -1;
      webViewRef.current?.injectJavaScript(
        `(function(){var h=Math.max(120,Math.round((window.innerHeight||600)*0.85));window.scrollBy({top:${sign}*h,behavior:'smooth'});})();true;`
      );
    });
  }, [book.id]);

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.link} />
        <Text style={[styles.statusText, { color: palette.muted }]}>Reading DjVu document...</Text>
      </View>
    );
  }

  if (error || pages.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <Text style={[styles.errorTitle, { color: palette.text }]}>Unable to open DjVu</Text>
        <Text style={[styles.statusText, { color: palette.muted }]}>{error || 'No readable pages in document.'}</Text>
      </View>
    );
  }

  const renderedPagesHtml = pages
    .map((p, idx) => {
      const body = p.text
        ? p.text.split('\n\n').map((para) => `<p>${sanitizeHtml(para)}</p>`).join('\n')
        : '<p>Page content empty.</p>';
      return `<section class="djvu-page" data-page="${idx}">
        <div class="page-badge">DjVu Page ${idx + 1} of ${pages.length}</div>
        ${body}
      </section>`;
    })
    .join('\n');

  const initialPageIdx = (() => {
    if (!targetCfi) return 0;
    const n = parseInt(targetCfi.replace(/^page[:_]/, ''), 10);
    return !Number.isNaN(n) && n >= 1 && n <= pages.length ? n - 1 : 0;
  })();

  const scriptNonce = createReaderNonce();
  const injectedHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=3.0, user-scalable=yes">
      <style>
        * { box-sizing: border-box; }
        body {
          background-color: ${palette.bg};
          color: ${palette.text};
          font-family: ${settings.fontFamily || 'serif'};
          font-size: ${settings.fontSize}px;
          line-height: ${settings.lineHeight};
          padding: 24px ${settings.margin}px 60px ${settings.margin}px;
          margin: 0;
          text-align: ${settings.alignment};
          word-wrap: break-word;
        }
        p {
          margin-top: 0;
          margin-bottom: 1em;
          text-indent: 1em;
        }
        .djvu-page {
          padding-bottom: 24px;
          margin-bottom: 24px;
          border-bottom: 1px solid ${palette.muted}33;
        }
        .djvu-page:last-of-type { border-bottom: none; }
        .page-badge {
          text-align: center;
          font-size: 11px;
          color: ${palette.muted};
          margin-bottom: 20px;
        }
      </style>
    </head>
    <body>
      ${renderedPagesHtml}
      ${readerScript(
        `
        (function() {
          var lastPage = ${initialPageIdx};
          var initEl = document.querySelector('.djvu-page[data-page="${initialPageIdx}"]');
          if (initEl && ${initialPageIdx} > 0) {
            setTimeout(function() { initEl.scrollIntoView({ block: 'start', behavior: 'auto' }); }, 60);
          }
          var raf = 0;
          window.addEventListener('scroll', function() {
            if (raf) return;
            raf = requestAnimationFrame(function() {
              raf = 0;
              var sections = document.querySelectorAll('.djvu-page');
              var mid = (window.innerHeight || 640) * 0.4;
              var best = lastPage;
              var bestDist = Infinity;
              for (var i = 0; i < sections.length; i++) {
                var r = sections[i].getBoundingClientRect();
                var d = Math.abs((r.top + r.bottom) * 0.5 - mid);
                if (d < bestDist) { bestDist = d; best = i; }
              }
              if (best !== lastPage) {
                lastPage = best;
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pageChange', page: best }));
              }
            });
          }, { passive: true });
          document.body.addEventListener('click', function(e) {
            var tgt = e.target;
            while (tgt && tgt.nodeType === 1) {
              var tag = tgt.tagName;
              if (tag === 'A' || tag === 'BUTTON' || tag === 'INPUT' || tgt.getAttribute('role') === 'button') return;
              tgt = tgt.parentElement;
            }
            var sel = window.getSelection ? window.getSelection() : null;
            if (sel && String(sel.toString() || '').trim().length > 0) return;
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'tap',
              xRatio: e.clientX / (window.innerWidth || 1)
            }));
          });
        })();

        ${SELECTION_WATCHER_JS}
      `,
        scriptNonce
      )}
    </body>
    </html>
  `;

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <WebView
        ref={webViewRef}
        {...READER_WEBVIEW_PROPS}
        source={{ html: withReaderCsp(injectedHtml, scriptNonce) }}
        style={{ backgroundColor: palette.bg }}
        onMessage={handleMessage}
        scrollEnabled={true}
      />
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
    padding: 24,
  },
  statusText: {
    marginTop: 12,
    fontSize: 14,
    textAlign: 'center',
  },
  errorTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
});
