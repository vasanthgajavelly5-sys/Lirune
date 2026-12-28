/**
 * Lirune Reader Mobile — Spreadsheet Reader View Component
 * Supports CSV, TSV, XLSX, XLS, ODS, XLSM, XLSB, XLTX, XLTM.
 * Renders structured table with sheet tabs, theme support, and text search.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, ScrollView, TouchableOpacity } from 'react-native';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { toFileUri } from '@/services/storage/FileStorage';
import { Book, ReaderSettings, SearchResult } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { getCssFontFamily } from '@/theme/Typography';
import { SpreadsheetParser, ParsedSpreadsheet } from '@/services/spreadsheet/SpreadsheetParser';
import { READER_WEBVIEW_PROPS, allowReaderNavigation, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import { useWebViewAutoScroll } from '@/hooks/useAutoScroll';
import type { AutoScrollCommand, AutoScrollWebViewEvent } from '@/services/reader/autoScroll';
import { logger } from '@/utils/logger';

const TAG = 'SpreadsheetReaderView';
const MAX_SEARCH_RESULTS = 500;

interface SpreadsheetReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange: (percent: number, cfi?: string, chapter?: string) => void;
  searchQuery?: string;
  onSearchResults?: (results: SearchResult[]) => void;
  onContentTextChange?: (html: string) => void;
  targetCfi?: string | null;
  autoScroll?: AutoScrollCommand | null;
  onAutoScrollEvent?: (event: AutoScrollWebViewEvent) => void;
}

export function SpreadsheetReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
  searchQuery = '',
  onSearchResults,
  onContentTextChange,
  targetCfi,
  autoScroll,
  onAutoScrollEvent,
}: SpreadsheetReaderViewProps) {
  const [parsedData, setParsedData] = useState<ParsedSpreadsheet | null>(null);
  useEffect(() => {
    if (parsedData) onContentTextChange?.(parsedData.html);
  }, [parsedData, onContentTextChange]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState(0);
  const webViewRef = useRef<WebView>(null);
  const targetRowRef = useRef<number | null>(null);
  const scriptNonceRef = useRef<string | null>(null);
  if (!scriptNonceRef.current) {
    scriptNonceRef.current = createReaderNonce();
  }
  const scriptNonce = scriptNonceRef.current;

  const palette = READER_THEMES[settings.theme] || READER_THEMES.sepia;

  useEffect(() => {
    let active = true;
    async function loadSpreadsheet() {
      setIsLoading(true);
      setError(null);
      try {
        const filePath = toFileUri(book.filePath || book.uri || '');
        const ext = ((book.format || '').trim() || (book.originalName || book.title || filePath).split('.').pop() || '').toLowerCase();

        let result: ParsedSpreadsheet;
        if (ext === 'xlsb') {
          const base64 = await FileSystem.readAsStringAsync(filePath, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const binStr = atob(base64);
          const bytes = new Uint8Array(binStr.length);
          for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
          result = await SpreadsheetParser.parseXlsb(bytes);
        } else if (ext === 'ods') {
          const base64 = await FileSystem.readAsStringAsync(filePath, {
            encoding: FileSystem.EncodingType.Base64,
          });
          result = await SpreadsheetParser.parseOds(base64);
        } else if (ext === 'csv' || ext === 'tsv') {
          const content = await FileSystem.readAsStringAsync(filePath, {
            encoding: FileSystem.EncodingType.UTF8,
          });
          const bytes = new TextEncoder().encode(content);
          result = SpreadsheetParser.parseCsv(bytes, ext === 'tsv' ? '\t' : undefined);
        } else if (ext === 'xls') {
          const base64 = await FileSystem.readAsStringAsync(filePath, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const binStr = atob(base64);
          const bytes = new Uint8Array(binStr.length);
          for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
          result = SpreadsheetParser.parseXls(bytes);
        } else {
          // XLSX, XLSM, XLTX, XLTM
          const base64 = await FileSystem.readAsStringAsync(filePath, {
            encoding: FileSystem.EncodingType.Base64,
          });
          result = await SpreadsheetParser.parseXlsx(base64);
        }

        if (!active) return;
        setParsedData(result);
        setSelectedSheetIndex(0);
        setIsLoading(false);
        onProgressChange(100, 'sheet:1', result.title);
      } catch (err: any) {
        logger.error(TAG, 'Failed to parse spreadsheet', err);
        if (active) {
          setError(err?.message || 'Could not parse spreadsheet.');
          setIsLoading(false);
        }
      }
    }

    loadSpreadsheet();
    return () => {
      active = false;
    };
  }, [book.filePath, book.format, book.uri, book.originalName, book.title, onProgressChange]);

  useEffect(() => {
    if (!parsedData || !searchQuery.trim()) {
      onSearchResults?.([]);
      return;
    }
    const query = searchQuery.toLocaleLowerCase();
    const sheet = parsedData.sheets[selectedSheetIndex];
    const results: SearchResult[] = [];
    if (sheet) {
      const rows = [sheet.headers, ...sheet.rows];
      for (let rowIndex = 0; rowIndex < rows.length && results.length < MAX_SEARCH_RESULTS; rowIndex++) {
        const row = rows[rowIndex];
        for (let columnIndex = 0; columnIndex < row.length && results.length < MAX_SEARCH_RESULTS; columnIndex++) {
          const text = String(row[columnIndex] || '');
          const matchIndex = text.toLocaleLowerCase().indexOf(query);
          if (matchIndex < 0) continue;
          results.push({
            cfi: `sheet:${selectedSheetIndex + 1}:row:${rowIndex + 1}:col:${columnIndex + 1}`,
            label: `${sheet.name}, row ${rowIndex + 1}, column ${columnIndex + 1}`,
            excerpt: text.slice(Math.max(0, matchIndex - 35), Math.min(text.length, matchIndex + query.length + 50)),
          });
        }
      }
    }
    onSearchResults?.(results);
  }, [parsedData, selectedSheetIndex, searchQuery, onSearchResults]);

  useEffect(() => {
    const match = /^sheet:(\d+):row:(\d+):col:(\d+)$/.exec(String(targetCfi || ''));
    if (!match) return;
    const sheetIndex = Math.max(0, Math.min(Number(match[1]) - 1, (parsedData?.sheets.length || 1) - 1));
    const row = Number(match[2]);
    if (sheetIndex === selectedSheetIndex) {
      targetRowRef.current = null;
      webViewRef.current?.injectJavaScript(`(function(){var row=document.querySelector('[data-row="${row}"]');if(row)row.scrollIntoView({block:'center'});})();true;`);
    } else {
      targetRowRef.current = row;
      setSelectedSheetIndex(sheetIndex);
    }
  }, [targetCfi, parsedData?.sheets.length, selectedSheetIndex]);

  const cssFont = getCssFontFamily(settings.fontFamily);
  const selectedSheet = parsedData?.sheets[selectedSheetIndex];
  const selectedSheetHtml = parsedData && selectedSheet
    ? SpreadsheetParser.renderHtml([selectedSheet], parsedData.title)
    : parsedData?.html;
  const injectedHtml = parsedData && selectedSheetHtml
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
      font-size: ${settings.fontSize}px;
      margin: 0;
      padding: 16px;
      overflow-x: auto;
    }
    .lirune-spreadsheet-title {
      font-size: 1.4em;
      margin-bottom: 12px;
      color: ${palette.text};
    }
    .lirune-sheet-name {
      font-size: 1.1em;
      margin-top: 24px;
      margin-bottom: 8px;
      color: ${palette.link};
    }
    .lirune-table-wrapper {
      overflow-x: auto;
      max-width: 100%;
      border: 1px solid ${palette.border};
      border-radius: 6px;
    }
    .lirune-table {
      border-collapse: collapse;
      width: 100%;
      min-width: 100%;
    }
    .lirune-table th {
      background-color: ${palette.surface || palette.bg};
      color: ${palette.text};
      font-weight: bold;
      border: 1px solid ${palette.border};
      padding: 8px 10px;
      text-align: left;
      white-space: nowrap;
    }
    .lirune-table td {
      border: 1px solid ${palette.border};
      padding: 6px 10px;
      color: ${palette.text};
      overflow-wrap: break-word;
    }
    .lirune-table tr:nth-child(even) {
      background-color: rgba(128, 128, 128, 0.05);
    }
  </style>
</head>
<body>
  ${selectedSheetHtml}
  ${readerScript("document.body.addEventListener('click', function() { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'tap' })); });", scriptNonce)}
</body>
</html>`
    : '';

  const webViewSource = useMemo(
    () => ({ html: injectedHtml ? withReaderCsp(injectedHtml, scriptNonce) : '' }),
    [injectedHtml, scriptNonce]
  );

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

  if (isLoading || !parsedData) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.link} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      {parsedData.sheets.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sheetTabsScroll} contentContainerStyle={styles.sheetTabs}>
          {parsedData.sheets.map((sheet, index) => {
            const active = index === selectedSheetIndex;
            return (
              <TouchableOpacity
                key={`${sheet.name}-${index}`}
                style={[styles.sheetTab, { backgroundColor: active ? palette.surface || palette.bg : 'transparent', borderColor: active ? palette.link : palette.border }]}
                onPress={() => {
                  setSelectedSheetIndex(index);
                  onProgressChange(Math.round(((index + 1) / parsedData.sheets.length) * 100), `sheet:${index + 1}`, sheet.name);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text numberOfLines={1} style={{ color: active ? palette.text : palette.muted, fontSize: 12, fontWeight: active ? '700' : '500' }}>{sheet.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
      <WebView
        ref={webViewRef}
        source={webViewSource}
        {...READER_WEBVIEW_PROPS}
        onShouldStartLoadWithRequest={allowReaderNavigation}
        onLoadEnd={() => {
          syncAutoScrollOnLoad();
          const row = targetRowRef.current;
          if (row === null) return;
          targetRowRef.current = null;
          webViewRef.current?.injectJavaScript(`(function(){var row=document.querySelector('[data-row="${row}"]');if(row)row.scrollIntoView({block:'center'});})();true;`);
        }}
        onMessage={handleAutoScrollMessage}
        style={{ flex: 1, backgroundColor: palette.bg }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  sheetTabsScroll: { flexGrow: 0, flexShrink: 0 },
  sheetTabs: { paddingHorizontal: 12, paddingVertical: 8, gap: 6, alignItems: 'center' },
  sheetTab: { maxWidth: 180, minHeight: 32, paddingHorizontal: 12, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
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
