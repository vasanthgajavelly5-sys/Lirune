/**
 * Lirune Reader Mobile — MOBI / AZW / AZW3 Reader View Component
 * Renders decoded MOBI HTML through WebView with theme synchronization,
 * search, TOC, and pagination/scroll support.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { toFileUri } from '@/services/storage/FileStorage';
import { Book, ReaderSettings, TOCItem, SearchResult } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { getCssFontFamily } from '@/theme/Typography';
import { MobiParser } from '@/services/mobi/MobiParser';
import { SELECTION_WATCHER_JS, SelectionPayload } from '@/services/reader/selectionBridge';
import { useWebViewAutoScroll } from '@/hooks/useAutoScroll';
import type { AutoScrollCommand, AutoScrollWebViewEvent } from '@/services/reader/autoScroll';
import { READER_WEBVIEW_PROPS, allowReaderNavigation, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import { logger } from '@/utils/logger';
import { sanitizeHtml } from '@/services/security/sanitizeHtml';

const TAG = 'MobiReaderView';

interface MobiReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange: (percent: number, cfi?: string, chapter?: string) => void;
  onTOCLoaded?: (toc: TOCItem[]) => void;
  targetCfi?: string;
  onSearchResults?: (results: SearchResult[]) => void;
  onSelectionChange?: (payload: SelectionPayload) => void;
  onContentTextChange?: (html: string) => void;
  searchQuery?: string;
  autoScroll?: AutoScrollCommand | null;
  onAutoScrollEvent?: (event: AutoScrollWebViewEvent) => void;
}

export function MobiReaderView({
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
  autoScroll,
  onAutoScrollEvent,
}: MobiReaderViewProps) {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  useEffect(() => {
    if (htmlContent) onContentTextChange?.(htmlContent);
  }, [htmlContent, onContentTextChange]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const webViewRef = useRef<WebView>(null);

  const palette = READER_THEMES[settings.theme] || READER_THEMES.sepia;

  useEffect(() => {
    let active = true;
    async function loadMobi() {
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

        const parsed = MobiParser.parse(bytes);
        if (!active) return;

        setHtmlContent(parsed.html);
        setIsLoading(false);

        // Extract TOC headings
        if (onTOCLoaded) {
          const headings = parsed.html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi) || [];
          const toc: TOCItem[] = headings.map((h, i) => {
            let cleanText = h;
            while (/<[^>]+>/.test(cleanText)) {
              cleanText = cleanText.replace(/<[^>]+>/g, '');
            }
            cleanText = cleanText.trim();
            return {
              id: `sec_${i}`,
              label: cleanText || `Section ${i + 1}`,
              href: `#sec_${i}`,
              depth: 0,
            };
          });
          onTOCLoaded(toc);
        }
      } catch (err: any) {
        logger.error(TAG, 'Failed to parse MOBI document', err);
        if (active) {
          setError(err?.message || 'Could not parse MOBI content.');
          setIsLoading(false);
        }
      }
    }

    loadMobi();
    return () => {
      active = false;
    };
  }, [book.filePath, book.uri, onTOCLoaded]);

  useEffect(() => {
    const cssFont = getCssFontFamily(settings.fontFamily);
    const cssText = `
      html, body {
        background-color: ${palette.bg} !important;
        color: ${palette.text} !important;
        font-family: ${cssFont} !important;
        font-size: ${settings.fontSize}px !important;
        line-height: ${settings.lineHeight} !important;
        text-align: ${settings.alignment} !important;
        padding-left: ${settings.margin}px !important;
        padding-right: ${settings.margin}px !important;
      }
      p, div, span, h1, h2, h3, h4, li, blockquote {
        color: ${palette.text} !important;
        background-color: transparent !important;
      }
      p, div, span, li, blockquote {
        text-align: ${settings.alignment} !important;
      }
      center, [align="center"], [align="middle"], center *, [align="center"] *, [align="middle"] * {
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
        if (document.body) {
          document.body.style.setProperty('background-color', '${palette.bg}', 'important');
          document.body.style.setProperty('color', '${palette.text}', 'important');
          document.body.style.setProperty('font-family', \`${cssFont}\`, 'important');
          document.body.style.setProperty('font-size', '${settings.fontSize}px', 'important');
          document.body.style.setProperty('line-height', '${settings.lineHeight}', 'important');
          document.body.style.setProperty('text-align', '${settings.alignment}', 'important');
          document.body.style.setProperty('padding-left', '${settings.margin}px', 'important');
          document.body.style.setProperty('padding-right', '${settings.margin}px', 'important');
        }
      })(); true;
    `);
  }, [
    palette.bg,
    palette.text,
    palette.link,
    palette.muted,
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

  const { onMessage: handleAutoScrollMessage, syncAutoScrollOnLoad } = useWebViewAutoScroll(
    webViewRef,
    autoScroll,
    onAutoScrollEvent,
    handleMessage
  );

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.link} />
        <Text style={[styles.statusText, { color: palette.muted }]}>Reading MOBI content...</Text>
      </View>
    );
  }

  if (error || !htmlContent) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg }]}>
        <Text style={[styles.errorTitle, { color: palette.text }]}>Unable to render MOBI</Text>
        <Text style={[styles.statusText, { color: palette.muted }]}>{error || 'Document is empty.'}</Text>
      </View>
    );
  }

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
          font-family: ${getCssFontFamily(settings.fontFamily)};
          font-size: ${settings.fontSize}px;
          line-height: ${settings.lineHeight};
          padding: 24px ${settings.margin}px 60px ${settings.margin}px;
          margin: 0;
          text-align: ${settings.alignment};
          word-wrap: break-word;
          overflow-wrap: break-word;
        }
        p, div, span, li, blockquote {
          text-align: ${settings.alignment} !important;
          margin-bottom: ${settings.paragraphSpacing || 1.0}em;
        }
        center, [align="center"], [align="middle"], center *, [align="center"] *, [align="middle"] * {
          text-align: ${settings.alignment} !important;
        }
        blockquote {
          margin: 1em 0.5em;
          padding-left: 12px;
          border-left: 3px solid ${palette.muted};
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
        }
        p {
          margin-top: 0;
          margin-bottom: ${settings.paragraphSpacing || 1.0}em;
          text-indent: 1em;
          text-align: ${settings.alignment};
          overflow-wrap: break-word;
          word-break: break-word;
        }
        a {
          color: ${palette.link};
          text-decoration: none;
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
          padding-left: ${settings.margin}px !important;
          padding-right: ${settings.margin}px !important;
        }
        p, div, span, h1, h2, h3, h4, li, blockquote {
          color: ${palette.text} !important;
          background-color: transparent !important;
        }
        p {
          margin-bottom: ${settings.paragraphSpacing || 1.0}em !important;
          text-align: ${settings.alignment} !important;
        }
        center, [align="center"], [align="middle"] {
          text-align: ${settings.alignment} !important;
        }
        a {
          color: ${palette.link} !important;
        }
      </style>
    </head>
    <body>
      ${sanitizeHtml(htmlContent)}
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

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <WebView
        ref={webViewRef}
        {...READER_WEBVIEW_PROPS}
        source={{ html: withReaderCsp(injectedHtml, scriptNonce) }}
        style={{ backgroundColor: palette.bg }}
        onMessage={handleAutoScrollMessage}
        onLoadEnd={syncAutoScrollOnLoad}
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
