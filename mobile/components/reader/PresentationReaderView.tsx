/**
 * Lirune Reader Mobile — Presentation Reader View Component
 * Supports PPTX, PPTM, PPS, PPSX, PPSM, POTX, POTM, and ODP.
 * Renders slides with slide numbers, next/prev slide navigation, zoom and themes.
 */

import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { toFileUri } from '@/services/storage/FileStorage';
import { Book, ReaderSettings, SearchResult } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { getCssFontFamily } from '@/theme/Typography';
import { PptxParser, ParsedPptx } from '@/services/pptx/PptxParser';
import { OdpParser, ParsedOdp } from '@/services/odp/OdpParser';
import { READER_WEBVIEW_PROPS, allowReaderNavigation, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import { useWebViewAutoScroll } from '@/hooks/useAutoScroll';
import type { AutoScrollCommand, AutoScrollWebViewEvent } from '@/services/reader/autoScroll';
import { logger } from '@/utils/logger';

const TAG = 'PresentationReaderView';

interface PresentationReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange: (percent: number, cfi?: string, chapter?: string) => void;
  searchQuery?: string;
  onSearchResults?: (results: SearchResult[]) => void;
  onContentTextChange?: (html: string) => void;
  autoScroll?: AutoScrollCommand | null;
  onAutoScrollEvent?: (event: AutoScrollWebViewEvent) => void;
}

export function PresentationReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
  onContentTextChange,
  autoScroll,
  onAutoScrollEvent,
}: PresentationReaderViewProps) {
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
    async function loadPresentation() {
      setIsLoading(true);
      setError(null);
      try {
        const filePath = toFileUri(book.filePath || book.uri || '');
        const ext = ((book.format || '').trim() || (book.originalName || book.title || filePath).split('.').pop() || '').toLowerCase();

        const base64 = await FileSystem.readAsStringAsync(filePath, {
          encoding: FileSystem.EncodingType.Base64,
        });

        let renderedHtml = '';
        let count = 0;

        if (ext === 'odp') {
          const parsed: ParsedOdp = await OdpParser.parse(base64);
          renderedHtml = parsed.html;
          count = parsed.metadata.slideCount;
        } else {
          // PPTX, PPTM, PPS, PPSX, PPSM, POTX, POTM
          const parsed: ParsedPptx = await PptxParser.parse(base64);
          renderedHtml = parsed.html;
          count = parsed.metadata.slideCount;
        }

        if (!active) return;
        setHtmlContent(renderedHtml);
        setIsLoading(false);
        onProgressChange(100, 'slide:1', `Presentation (${count} slides)`);
      } catch (err: any) {
        logger.error(TAG, 'Failed to parse presentation', err);
        if (active) {
          setError(err?.message || 'Could not parse presentation file.');
          setIsLoading(false);
        }
      }
    }

    loadPresentation();
    return () => {
      active = false;
    };
  }, [book.filePath, book.format, book.uri, book.originalName, book.title, onProgressChange]);

  const cssFont = getCssFontFamily(settings.fontFamily);
  const scriptNonce = createReaderNonce();
  const injectedHtml = htmlContent
    ? `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=3.0, user-scalable=yes">
  <style>
    body {
      background-color: ${palette.bg};
      color: ${palette.text};
      font-family: ${cssFont};
      margin: 0;
      padding: 16px;
    }
    .lirune-slide {
      background-color: ${palette.surface || palette.bg};
      border: 1px solid ${palette.border};
      border-radius: 8px;
      padding: 24px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      position: relative;
    }
    .lirune-slide-canvas {
      background: transparent;
      border: none;
      padding: 0;
      margin: 0 auto 20px;
      box-shadow: none;
    }
    .lirune-slide-caption {
      font-size: 12px;
      font-weight: 600;
      opacity: 0.65;
      margin: 0 0 6px 2px;
    }
    .pptx-stage {
      position: relative;
      width: 100%;
      container-type: inline-size;
      overflow: hidden;
      border-radius: 8px;
      border: 1px solid ${palette.border};
      box-shadow: 0 4px 16px rgba(0,0,0,0.12);
      font-size: 0.5cqw;
      line-height: 1.15;
      font-family: system-ui, -apple-system, Roboto, Arial, sans-serif;
    }
    .pptx-shape {
      position: absolute;
      box-sizing: border-box;
      overflow: visible;
    }
    .pptx-pic {
      overflow: hidden;
    }
    .pptx-img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .pptx-p {
      margin: 0;
      padding: 0;
      line-height: 1.18;
      overflow-wrap: break-word;
    }
    .pptx-p-empty {
      line-height: 0.8;
    }
    .pptx-table-frame {
      overflow: auto;
    }
    .pptx-table {
      width: 100%;
      height: 100%;
      border-collapse: collapse;
    }
    .pptx-table td {
      border: 1px solid rgba(15, 23, 42, 0.14);
      padding: 0.3cqw 0.5cqw;
      vertical-align: middle;
    }
    .lirune-slide-number {
      position: absolute;
      top: 12px;
      right: 16px;
      font-size: 0.85em;
      opacity: 0.6;
      font-weight: bold;
    }
    .lirune-slide-title, .lirune-slide-heading {
      font-size: ${settings.fontSize * 1.3}px;
      color: ${palette.text};
      margin-top: 0;
      margin-bottom: 16px;
      line-height: 1.3;
    }
    .lirune-slide-text {
      font-size: ${settings.fontSize}px;
      line-height: ${settings.lineHeight};
      color: ${palette.text};
      margin-bottom: 12px;
    }
    .lirune-slide-image {
      max-width: 100%;
      height: auto;
      border-radius: 4px;
      margin-top: 12px;
      margin-bottom: 12px;
    }
  </style>
</head>
<body>
  ${htmlContent}
  ${readerScript("document.body.addEventListener('click', function() { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'tap' })); });", scriptNonce)}
</body>
</html>`
    : '';

  const { onMessage: handleAutoScrollMessage, syncAutoScrollOnLoad } = useWebViewAutoScroll(
    webViewRef,
    autoScroll,
    onAutoScrollEvent,
    (event) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (data.type === 'tap') onToggleControls();
      } catch {
        // ignore
      }
    }
  );

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <Text style={[styles.errorText, { color: palette.text }]}>{error}</Text>
      </View>
    );
  }

  if (isLoading || !htmlContent) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.link} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <WebView
        ref={webViewRef}
        source={{ html: withReaderCsp(injectedHtml, scriptNonce) }}
        {...READER_WEBVIEW_PROPS}
        textZoom={100}
        minimumFontSize={1}
        onShouldStartLoadWithRequest={allowReaderNavigation}
        onLoadEnd={syncAutoScrollOnLoad}
        onMessage={handleAutoScrollMessage}
        style={{ backgroundColor: palette.bg }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },
});
