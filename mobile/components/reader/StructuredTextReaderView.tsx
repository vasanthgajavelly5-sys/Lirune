/**
 * Lirune Reader Mobile — Structured Text Reader View Component
 * Supports XML, JSON, YAML/YML, and LOG.
 * Renders syntax-highlighted code lines with line numbers and theme support.
 */

import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, TouchableOpacity, TextInput } from 'react-native';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { toFileUri } from '@/services/storage/FileStorage';
import { Book, ReaderSettings, SearchResult } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { StructuredTextParser, ParsedStructuredText } from '@/services/structured/StructuredTextParser';
import { READER_WEBVIEW_PROPS, allowReaderNavigation, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import { useWebViewAutoScroll } from '@/hooks/useAutoScroll';
import { useStableInsets } from '@/hooks/useStableInsets';
import type { AutoScrollCommand, AutoScrollWebViewEvent } from '@/services/reader/autoScroll';
import { logger } from '@/utils/logger';

const TAG = 'StructuredTextReaderView';

interface StructuredTextReaderViewProps {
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

export function StructuredTextReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
  onContentTextChange,
  autoScroll,
  onAutoScrollEvent,
}: StructuredTextReaderViewProps) {
  const [parsedText, setParsedText] = useState<ParsedStructuredText | null>(null);
  const [rawJson, setRawJson] = useState('');
  const [jsonMode, setJsonMode] = useState<'tree' | 'pretty' | 'minified'>('tree');
  const [jsonFilter, setJsonFilter] = useState('');
  useEffect(() => {
    if (parsedText) onContentTextChange?.(parsedText.html);
  }, [parsedText, onContentTextChange]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const webViewRef = useRef<WebView>(null);
  const insets = useStableInsets();

  const palette = READER_THEMES[settings.theme] || READER_THEMES.sepia;

  useEffect(() => {
    let active = true;
    async function loadStructuredText() {
      setIsLoading(true);
      setError(null);
      try {
        const filePath = toFileUri(book.filePath || book.uri || '');
        const ext = ((book.format || '').trim() || (book.originalName || book.title || filePath).split('.').pop() || '').toLowerCase();

        const content = await FileSystem.readAsStringAsync(filePath, {
          encoding: FileSystem.EncodingType.UTF8,
        });

        let result: ParsedStructuredText;
        if (ext === 'json') {
          setRawJson(content);
          setJsonMode('tree');
          setJsonFilter('');
          result = StructuredTextParser.parseJson(content, book.title, 'tree');
        } else if (ext === 'yaml' || ext === 'yml') {
          result = StructuredTextParser.parseYaml(content, book.title);
        } else if (ext === 'log') {
          result = StructuredTextParser.parseLog(content, book.title);
        } else {
          // xml
          result = StructuredTextParser.parseXml(content, book.title);
        }

        if (!active) return;
        setParsedText(result);
        setIsLoading(false);
        onProgressChange(100, 'line:1', `${result.title} (${result.lineCount} lines)`);
      } catch (err: any) {
        logger.error(TAG, 'Failed to parse structured text', err);
        if (active) {
          setError(err?.message || 'Could not parse structured text.');
          setIsLoading(false);
        }
      }
    }

    loadStructuredText();
    return () => {
      active = false;
    };
  }, [book.filePath, book.uri, book.format, book.originalName, book.title, onProgressChange]);

  const scriptNonce = createReaderNonce();
  const injectedHtml = parsedText
    ? `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=3.0, user-scalable=yes">
  <style>
    body {
      background-color: ${palette.bg};
      color: ${palette.text};
      font-family: monospace;
      font-size: ${Math.max(12, settings.fontSize * 0.9)}px;
      line-height: 1.5;
      margin: 0;
      padding: 16px;
      overflow-x: auto;
    }
    .lirune-code-view {
      display: table;
      width: 100%;
    }
    .code-line {
      display: table-row;
    }
    .code-line:hover {
      background-color: rgba(128, 128, 128, 0.1);
    }
    .line-no {
      display: table-cell;
      user-select: none;
      padding-right: 16px;
      text-align: right;
      color: ${palette.border};
      width: 40px;
    }
    .line-content {
      display: table-cell;
      white-space: pre;
      word-break: normal;
    }
    .xml-tag { color: ${palette.link}; font-weight: bold; }
    .xml-attr { color: ${palette.link}; }
    .xml-val { color: ${palette.text}; }
    .json-key { color: ${palette.link}; font-weight: bold; }
    .json-page-card {
      max-width: 780px;
      margin: 8px auto 28px;
      padding: 18px 16px;
      border-radius: 14px;
      border: 1px solid ${palette.border};
      background-color: ${palette.surface || palette.bg};
      box-shadow: 0 4px 16px rgba(0,0,0,0.06);
    }
    .json-page-header { display: flex; align-items: center; gap: 10px; padding-bottom: 10px; border-bottom: 1px solid ${palette.border}; margin-bottom: 10px; }
    .json-format-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; background-color: rgba(37,99,235,0.14); color: ${palette.link}; font-size: 11px; font-weight: 700; }
    .json-doc-summary { font-size: 12px; color: ${palette.muted}; }
    .json-page-pathbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; background-color: ${palette.bg}; border: 1px solid ${palette.border}; margin-bottom: 12px; font-size: 12px; }
    .json-page-pathbar > span:first-child { color: ${palette.muted}; font-weight: 600; }
    .json-page-pathbar > code { flex: 1; font-family: monospace; color: ${palette.text}; overflow-wrap: anywhere; }
    #json-copy-feedback { color: ${palette.link}; font-size: 11px; font-weight: 600; }
    .json-page-footer { margin-top: 14px; padding-top: 10px; border-top: 1px solid ${palette.border}; text-align: center; font-size: 11px; color: ${palette.muted}; }
    .json-str { color: ${palette.text}; }
    .json-num { color: ${palette.link}; }
    .json-bool { color: ${palette.link}; font-weight: 600; }
    .json-null { color: ${palette.muted}; font-style: italic; }
    .json-tree { display: grid; gap: 4px; font-family: monospace; }
    .json-tree-node { margin-left: 8px; }
    .json-tree-node > summary { display: flex; align-items: center; gap: 8px; min-height: 30px; cursor: pointer; color: ${palette.link}; padding: 2px 6px; border-radius: 6px; }
    .json-tree-node > summary small { color: ${palette.muted}; font-size: 11px; }
    .json-tree-children { margin-left: 12px; padding-left: 10px; border-left: 1px solid ${palette.border}; }
    .json-tree-leaf { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 6px; border-radius: 6px; }
    .json-tree-value { display: block; padding: 4px 0; color: ${palette.muted}; }
    .is-selected-path { outline: 1px solid ${palette.link}; background-color: rgba(37,99,235,0.08); }
    .is-filtered-out { display: none !important; }
    .yaml-key { color: ${palette.link}; font-weight: bold; }
    .yaml-comment { color: ${palette.muted}; font-style: italic; }
    .log-error { background-color: ${palette.muted}; color: ${palette.link}; }
    .log-warn { background-color: rgba(242, 201, 76, 0.15); }
    .log-info { color: ${palette.link}; }
    .log-debug { color: ${palette.muted}; }
  </style>
</head>
<body>
  ${parsedText.html}
  ${readerScript(
    `
    document.body.addEventListener('click', function(event) {
      if (!event.target.closest('.json-tree-leaf, summary, details, .json-page-pathbar')) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'tap' }));
      }
    });
    document.addEventListener('click', function(event) {
      var target = event.target.closest('[data-path]');
      if (!target) return;
      var path = target.getAttribute('data-path') || '$';
      var activeEl = document.getElementById('json-active-path');
      var feedbackEl = document.getElementById('json-copy-feedback');
      if (activeEl) activeEl.textContent = path;
      document.querySelectorAll('.is-selected-path').forEach(function(el) { el.classList.remove('is-selected-path'); });
      target.classList.add('is-selected-path');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(path).then(function() {
          if (feedbackEl) { feedbackEl.textContent = 'Copied'; setTimeout(function() { feedbackEl.textContent = ''; }, 1400); }
        }).catch(function() {});
      }
    }, true);
    function applyJsonFilter(raw) {
      var q = String(raw || '').trim().toLowerCase();
      var leaves = document.querySelectorAll('.json-tree-leaf');
      var nodes = document.querySelectorAll('.json-tree-node');
      var root = document.querySelector('.json-tree > .json-tree-node');
      if (!q) {
        leaves.forEach(function(l) { l.classList.remove('is-filtered-out'); });
        nodes.forEach(function(n) { n.classList.remove('is-filtered-out'); n.open = (n === root); });
        return;
      }
      nodes.forEach(function(n) { n.classList.add('is-filtered-out'); n.open = false; });
      leaves.forEach(function(l) {
        var ok = (l.textContent || '').toLowerCase().includes(q);
        l.classList.toggle('is-filtered-out', !ok);
        if (ok) {
          var p = l.parentElement && l.parentElement.closest('details.json-tree-node');
          while (p) {
            p.classList.remove('is-filtered-out');
            p.open = true;
            p = p.parentElement && p.parentElement.closest('details.json-tree-node');
          }
        }
      });
      nodes.forEach(function(n) {
        var s = n.querySelector(':scope > summary');
        if (s && (s.textContent || '').toLowerCase().includes(q)) {
          var p = n;
          while (p) {
            p.classList.remove('is-filtered-out');
            p.open = true;
            p = p.parentElement && p.parentElement.closest('details.json-tree-node');
          }
        }
      });
    }
    function handleJsonHostMessage(event) {
      try {
        if (!event || typeof event.data !== 'string' || event.data.length > 4096) return;
        if (event.source && event.source !== window && event.origin && event.origin !== 'null' && event.origin !== window.location.origin) return;
        var msg = JSON.parse(event.data);
        if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
        if (msg.type === 'jsonFilter') {
          if (typeof msg.query !== 'string') return;
          applyJsonFilter(msg.query.slice(0, 256));
        } else if (msg.type === 'jsonExpandAll') {
          document.querySelectorAll('details.json-tree-node').forEach(function(n) { n.open = true; });
        } else if (msg.type === 'jsonCollapseAll') {
          var r = document.querySelector('.json-tree > details.json-tree-node');
          document.querySelectorAll('details.json-tree-node').forEach(function(n) { n.open = (n === r); });
        }
      } catch (e) {}
    }
    window.addEventListener('message', handleJsonHostMessage);
    document.addEventListener('message', handleJsonHostMessage);
  `,
    scriptNonce
  )}
</body>
</html>`
    : '';

  const { onMessage: handleAutoScrollMessage, syncAutoScrollOnLoad } = useWebViewAutoScroll(
    webViewRef,
    autoScroll,
    onAutoScrollEvent,
    (event) => {
      try {
        if (typeof event?.nativeEvent?.data !== 'string' || event.nativeEvent.data.length > 4096) return;
        const data = JSON.parse(event.nativeEvent.data);
        if (data && typeof data === 'object' && !Array.isArray(data) && data.type === 'tap') onToggleControls();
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

  if (isLoading || !parsedText) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.link} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {parsedText.format === 'json' && (
        <View style={[styles.toolbar, { borderBottomColor: palette.border }]}>
          <View style={styles.toolbarRow}>
            <View style={styles.modeGroup}>
              {(['tree', 'pretty', 'minified'] as const).map((mode) => {
                const active = jsonMode === mode;
                const label = mode === 'tree' ? 'Tree' : mode === 'pretty' ? 'Pretty' : 'Minified';
                return (
                  <TouchableOpacity
                    key={mode}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setJsonMode(mode);
                      setParsedText(StructuredTextParser.parseJson(rawJson, book.title, mode));
                    }}
                    style={[
                      styles.formatButton,
                      {
                        borderColor: active ? palette.link : palette.border,
                        backgroundColor: active ? palette.link : (palette.surface || palette.bg),
                      },
                    ]}
                  >
                    <Text style={{ color: active ? palette.bg : palette.text, fontSize: 12, fontWeight: '600' }}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {jsonMode === 'tree' && (
              <View style={styles.modeGroup}>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => webViewRef.current?.postMessage(JSON.stringify({ type: 'jsonExpandAll' }))}
                  style={[styles.formatButton, { borderColor: palette.border, backgroundColor: palette.surface || palette.bg }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '500' }}>Expand</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => webViewRef.current?.postMessage(JSON.stringify({ type: 'jsonCollapseAll' }))}
                  style={[styles.formatButton, { borderColor: palette.border, backgroundColor: palette.surface || palette.bg }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '500' }}>Collapse</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
          {jsonMode === 'tree' && (
            <TextInput
              value={jsonFilter}
              onChangeText={(q) => {
                setJsonFilter(q);
                webViewRef.current?.postMessage(JSON.stringify({ type: 'jsonFilter', query: q }));
              }}
              placeholder="Filter keys or values..."
              placeholderTextColor={palette.muted}
              style={[styles.filterInput, { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface || palette.bg }]}
            />
          )}
        </View>
      )}
      <WebView
        ref={webViewRef}
        source={{ html: withReaderCsp(injectedHtml, scriptNonce) }}
        {...READER_WEBVIEW_PROPS}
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
  toolbar: { paddingHorizontal: 14, paddingVertical: 8, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  modeGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  formatButton: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderRadius: 9 },
  filterInput: { height: 36, paddingHorizontal: 10, borderWidth: 1, borderRadius: 9, fontSize: 13 },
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
