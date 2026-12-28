/**
 * Lirune Reader Mobile — DOCX Reader View Component
 * Renders DOCX content in reflowable reader with theme support, progress, and text selection.
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { toFileUri } from '@/services/storage/FileStorage';
import { Book, ReaderSettings, TOCItem, SearchResult } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { getCssFontFamily } from '@/theme/Typography';
import { DocxParser } from '@/services/docx/DocxParser';
import { SELECTION_WATCHER_JS, SelectionPayload } from '@/services/reader/selectionBridge';
import { useWebViewAutoScroll } from '@/hooks/useAutoScroll';
import type { AutoScrollCommand, AutoScrollWebViewEvent } from '@/services/reader/autoScroll';
import { READER_WEBVIEW_PROPS, allowReaderNavigation, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import { logger } from '@/utils/logger';
import { sanitizeHtml } from '@/services/security/sanitizeHtml';

const TAG = 'DocxReaderView';

interface DocxReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange: (percent: number, cfi?: string, chapter?: string) => void;
  onChapterCountLoaded?: (count: number) => void;
  onTOCLoaded?: (toc: TOCItem[]) => void;
  targetCfi?: string;
  onSearchResults?: (results: SearchResult[]) => void;
  onSelectionChange?: (payload: SelectionPayload) => void;
  onContentTextChange?: (html: string) => void;
  searchQuery?: string;
  autoScroll?: AutoScrollCommand | null;
  onAutoScrollEvent?: (event: AutoScrollWebViewEvent) => void;
}

export function DocxReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
  onChapterCountLoaded,
  onTOCLoaded,
  targetCfi,
  onSearchResults,
  onSelectionChange,
  onContentTextChange,
  searchQuery,
  autoScroll,
  onAutoScrollEvent,
}: DocxReaderViewProps) {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const webViewRef = useRef<WebView>(null);
  const callbacksRef = useRef({ onChapterCountLoaded, onContentTextChange, onTOCLoaded });
  callbacksRef.current = { onChapterCountLoaded, onContentTextChange, onTOCLoaded };
  const scriptNonceRef = useRef<string | null>(null);
  if (!scriptNonceRef.current) {
    scriptNonceRef.current = createReaderNonce();
  }
  const scriptNonce = scriptNonceRef.current;

  const palette = READER_THEMES[settings.theme] || READER_THEMES.sepia;

  useEffect(() => {
    let active = true;
    async function loadDocx() {
      setIsLoading(true);
      setError(null);
      try {
        const filePath = toFileUri(book.filePath || book.uri || '');
        const base64 = await FileSystem.readAsStringAsync(filePath, {
          encoding: FileSystem.EncodingType.Base64,
        });

        const parsed = await DocxParser.parse(base64);
        if (!active) return;

        setHtmlContent(parsed.html);
        callbacksRef.current.onContentTextChange?.(parsed.html);
        setIsLoading(false);

        // Extract TOC from headings
        const headings = parsed.html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi) || [];
        callbacksRef.current.onChapterCountLoaded?.(Math.max(1, headings.length));
        if (callbacksRef.current.onTOCLoaded) {
          const toc: TOCItem[] = headings.map((h, i) => {
            let cleanText = h;
            while (/<[^>]+>/.test(cleanText)) {
              cleanText = cleanText.replace(/<[^>]+>/g, '');
            }
            cleanText = cleanText.trim();
            return {
              id: `sec_${i}`,
              label: cleanText || `Heading ${i + 1}`,
              href: `#sec_${i}`,
              depth: 0,
            };
          });
          callbacksRef.current.onTOCLoaded(toc);
        }
      } catch (err: any) {
        logger.error(TAG, 'Failed to parse DOCX document', err);
        if (active) {
          setError(err?.message || 'Could not parse Word document.');
          setIsLoading(false);
        }
      }
    }

    loadDocx();
    return () => {
      active = false;
    };
  }, [book.filePath, book.uri]);

  useEffect(() => {
    const cssFont = getCssFontFamily(settings.fontFamily);
    const cardBg = palette.surface || palette.bg;
    const cssText = `
      html, body {
        background-color: ${palette.bg} !important;
        color: ${palette.text} !important;
        font-family: ${cssFont} !important;
        font-size: ${settings.fontSize}px !important;
        line-height: ${settings.lineHeight} !important;
        text-align: ${settings.alignment} !important;
      }
      .word-viewport {
        padding-left: ${settings.margin}px !important;
        padding-right: ${settings.margin}px !important;
      }
      .word-page-card {
        background-color: ${cardBg} !important;
        color: ${palette.text} !important;
      }
      .word-page-content, p, div, span, h1, h2, h3, h4, li, blockquote {
        color: ${palette.text} !important;
      }
      p {
        margin-bottom: ${settings.paragraphSpacing || 1.0}em !important;
        text-align: ${settings.alignment} !important;
      }
      a {
        color: ${palette.link} !important;
      }
    `;
    const escaped = cssText.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\n/g, ' ');
    webViewRef.current?.injectJavaScript(`
      (function() {
        var el = document.getElementById('reader-theme-override');
        if (el) {
          el.textContent = \`${escaped}\`;
        }
      })(); true;
    `);
  }, [
    palette.bg,
    palette.surface,
    palette.text,
    palette.link,
    settings.fontFamily,
    settings.fontSize,
    settings.lineHeight,
    settings.paragraphSpacing,
    settings.margin,
    settings.alignment,
  ]);

  const handleMessage = useCallback(
    (e: WebViewMessageEvent) => {
      try {
        const data = JSON.parse(e.nativeEvent.data);
        if (data.type === 'toggleControls') {
          onToggleControls();
        } else if (data.type === 'progress') {
          onProgressChange(data.percent || 0, data.cfi, data.chapter);
        } else if (data.type === 'selection' && onSelectionChange) {
          onSelectionChange(data.payload);
        }
      } catch {
        // Ignore non-json
      }
    },
    [onToggleControls, onProgressChange, onSelectionChange]
  );

  const handleLoadEnd = useCallback(() => {
    if (!targetCfi?.startsWith('scroll:')) return;
    const offset = Number.parseInt(targetCfi.replace('scroll:', ''), 10);
    if (!Number.isFinite(offset) || offset < 0) return;
    webViewRef.current?.injectJavaScript(`window.scrollTo(0, ${offset}); true;`);
  }, [targetCfi]);

  const { onMessage: handleAutoScrollMessage, syncAutoScrollOnLoad } = useWebViewAutoScroll(
    webViewRef,
    autoScroll,
    onAutoScrollEvent,
    handleMessage
  );

  const webViewSource = useMemo(() => {
    if (!htmlContent) return { html: '' };
    const cardBg = palette.surface || palette.bg;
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
          font-family: ${getCssFontFamily(settings.fontFamily)};
          font-size: ${settings.fontSize}px;
          line-height: ${settings.lineHeight};
          margin: 0;
          padding: 0;
          text-align: ${settings.alignment};
          overflow-x: hidden;
        }
        .word-viewport {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 24px ${settings.margin}px 60px ${settings.margin}px;
          width: 100%;
          box-sizing: border-box;
        }
        .word-page-card {
          width: 100%;
          max-width: 816px;
          background-color: ${cardBg};
          color: ${palette.text};
          padding: 28px 20px;
          border-radius: 6px;
          box-shadow: 0 4px 18px rgba(0, 0, 0, 0.08);
          border: 1px solid rgba(128, 128, 128, 0.18);
          box-sizing: border-box;
          overflow: hidden;
        }
        .word-page-content {
          width: 100%;
          overflow-wrap: break-word;
          word-break: break-word;
        }
        img {
          max-width: 100%;
          height: auto;
          display: block;
          margin: 12px auto;
        }
        h1, h2, h3, h4 {
          color: ${palette.text};
          margin-top: 1.4em;
          margin-bottom: 0.6em;
          line-height: 1.25;
          overflow-wrap: break-word;
          word-break: break-word;
        }
        p {
          margin-top: 0;
          margin-bottom: ${settings.paragraphSpacing || 1.0}em;
          text-indent: 1em;
          text-align: ${settings.alignment};
          overflow-wrap: break-word;
          word-break: break-word;
        }
        table {
          max-width: 100%;
          border-collapse: collapse;
          margin: 1em 0;
          overflow-x: auto;
          display: block;
        }
        td, th {
          border: 1px solid rgba(128, 128, 128, 0.3);
          padding: 6px 10px;
        }
        a {
          color: ${palette.link};
          text-decoration: underline;
        }
      </style>
      <style id="reader-theme-override">
        html, body {
          background-color: ${palette.bg} !important;
          color: ${palette.text} !important;
          font-family: ${getCssFontFamily(settings.fontFamily)} !important;
          font-size: ${settings.fontSize}px !important;
          line-height: ${settings.lineHeight} !important;
          text-align: ${settings.alignment} !important;
        }
        .word-viewport {
          padding-left: ${settings.margin}px !important;
          padding-right: ${settings.margin}px !important;
        }
        .word-page-card {
          background-color: ${cardBg} !important;
          color: ${palette.text} !important;
        }
        .word-page-content, p, div, span, h1, h2, h3, h4, li, blockquote {
          color: ${palette.text} !important;
        }
        p {
          margin-bottom: ${settings.paragraphSpacing || 1.0}em !important;
          text-align: ${settings.alignment} !important;
        }
        a {
          color: ${palette.link} !important;
        }
      </style>
    </head>
    <body>
      <div class="word-viewport">
        <article class="word-page-card">
          <div class="word-page-content">
            ${sanitizeHtml(htmlContent)}
          </div>
        </article>
      </div>
      ${readerScript(
        `
        document.body.addEventListener('click', function(e) {
          if (e.target.tagName !== 'A') {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'toggleControls' }));
          }
        });

        window.addEventListener('scroll', function() {
          var total = document.documentElement.scrollHeight - window.innerHeight;
          var percent = total > 0 ? Math.min(100, Math.round((window.scrollY / total) * 100)) : 0;
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'progress',
            percent: percent,
            cfi: 'scroll:' + window.scrollY
          }));
        }, { passive: true });

        ${SELECTION_WATCHER_JS}
      `,
        scriptNonce
      )}
    </body>
    </html>
  `;
    return { html: withReaderCsp(injectedHtml, scriptNonce) };
    // Theme/typography updates after initial mount are injected live via #reader-theme-override.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [htmlContent, scriptNonce]);

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.link} />
        <Text style={[styles.statusText, { color: palette.muted }]}>Reading Word document...</Text>
      </View>
    );
  }

  if (error || !htmlContent) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <Text style={[styles.errorTitle, { color: palette.text }]}>Unable to open Word document</Text>
        <Text style={[styles.statusText, { color: palette.muted }]}>{error || 'Document is empty.'}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <WebView
        ref={webViewRef}
        {...READER_WEBVIEW_PROPS}
        source={webViewSource}
        style={{ flex: 1, backgroundColor: palette.bg }}
        onMessage={handleAutoScrollMessage}
        onLoadEnd={() => {
          handleLoadEnd();
          syncAutoScrollOnLoad();
        }}
        onShouldStartLoadWithRequest={allowReaderNavigation}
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
