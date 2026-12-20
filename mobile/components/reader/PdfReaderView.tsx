/**
 * Lirune Reader Mobile — Offline PDF Reader
 *
 * The document is streamed into the WebView in chunks instead of being pasted
 * into the HTML as one base64 string: a 60 MB PDF used to exist three times over
 * (base64 string, decoded buffer, pdf.js copy) and the WebView was killed for it.
 *
 * Layout is pushed to the page instead of being baked into the document, so a
 * rotation or a controls toggle re-renders the current page rather than rebuilding
 * the whole viewer.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { toFileUri } from '@/services/storage/FileStorage';
import { useStableInsets } from '@/hooks/useStableInsets';
import { useWebViewRecovery } from '@/hooks/useWebViewRecovery';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { Book, Highlight, ReaderSettings, SearchResult } from '@/models/Book';
import { PDFJS_SOURCE, PDFJS_WORKER } from '@/services/pdf/pdfjsAssets';
import { escapeForInlineScript } from '@/services/pdf/escapeForTemplateLiteral';
import { READER_WEBVIEW_PROPS, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import { subscribePageNavigation } from '@/services/reader/pageNavigationBus';
import { resolveTapZoneAction } from '@/services/reader/tapZones';
import { DEFAULT_HIGHLIGHT_COLOR, READER_THEMES } from '@/theme/Colors';
import { useLibraryStore } from '@/state/libraryStore';
import { SelectionPayload } from '@/services/reader/selectionBridge';
import { logger } from '@/utils/logger';
import { PdfSigningModal } from '@/components/reader/PdfSigningModal';

const TAG = 'PdfReaderView';

// pdf.js is vendored into the bundle (see scripts/gen-pdfjs.js) and escaped lazily on first
// PDF open rather than at module load, keeping non-PDF startup memory free of ~4 MB string allocations.
let cachedPdfjsInline: { source: string; worker: string } | null = null;
function getPdfjsInlineAssets(): { source: string; worker: string } {
  if (!cachedPdfjsInline) {
    cachedPdfjsInline = {
      source: escapeForInlineScript(PDFJS_SOURCE),
      worker: escapeForInlineScript(PDFJS_WORKER),
    };
  }
  return cachedPdfjsInline;
}

/** Base64 characters per chunk. 512KB of base64 is ~384KB of file. */
const CHUNK_BASE64_CHARS = 512 * 1024;

/** Canvas pixel budget; past this a page rasterises into a texture Android refuses. */
const MAX_CANVAS_PIXELS = 16_000_000;

/** Above this, opening the document on a low-RAM device is likely to fail. */
const LARGE_FILE_WARNING_BYTES = 150 * 1024 * 1024;

type FitMode = 'width' | 'page';

interface PdfReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange: (percent: number, cfi?: string, chapter?: string) => void;
  onTotalPagesLoaded?: (pages: number) => void;
  onTOCLoaded?: (items: { id: string; label: string; href?: string }[]) => void;
  targetCfi?: string | null;
  searchQuery?: string;
  onSearchResults?: (results: SearchResult[]) => void;
  onSelectionChange?: (payload: SelectionPayload) => void;
  onContentTextChange?: (text: string) => void;
  highlights?: Highlight[];
}

export function PdfReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
  onTotalPagesLoaded,
  onTOCLoaded,
  targetCfi,
  searchQuery,
  onSearchResults,
  onSelectionChange,
  onContentTextChange,
  highlights = [],
}: PdfReaderViewProps) {
  const insets = useStableInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const updateBook = useLibraryStore((state) => state.updateBook);

  const [loadProgress, setLoadProgress] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [webViewReady, setWebViewReady] = useState<boolean>(false);
  const webViewReadyRef = useRef<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [passwordPrompt, setPasswordPrompt] = useState<boolean>(false);
  const [passwordDraft, setPasswordDraft] = useState<string>('');
  const [fitMode, setFitMode] = useState<FitMode>(() =>
    book.metadata?.pdfFit === 'page' ? 'page' : 'width'
  );
  const [attempt, setAttempt] = useState(0);

  const webViewRef = useRef<WebView>(null);
  // A killed renderer must not leave the reader blank: the position is persisted
  // and the viewer is rebuilt from the start of the file.
  const recovery = useWebViewRecovery({
    scope: `pdf-${book.id}`,
    savePosition: () => {
      onProgressChange(
        Math.round((currentPageRef.current / Math.max(1, totalPagesRef.current)) * 100),
        `page:${currentPageRef.current}`,
        `Page ${currentPageRef.current}`
      );
    },
  });
  const totalPagesRef = useRef<number>(0);
  const pendingPageRef = useRef<number | null>(null);
  const currentPageRef = useRef<number>(1);
  const fitModeRef = useRef<FitMode>(fitMode);
  const searchQueryRef = useRef<string>(searchQuery || '');
  const searchResultsRef = useRef<SearchResult[]>([]);
  const [searchCount, setSearchCount] = useState<number>(0);
  const [isSigningOpen, setIsSigningOpen] = useState<boolean>(false);

  const palette = READER_THEMES[settings.theme] || READER_THEMES.night;
  const bookPath = toFileUri(book.filePath || book.uri || '');

  // Mirrors for values the injected scripts need but must not re-subscribe to.
  useEffect(() => {
    fitModeRef.current = fitMode;
  }, [fitMode]);
  useEffect(() => {
    searchQueryRef.current = searchQuery || '';
  }, [searchQuery]);

  useEffect(() => {
    if (!webViewReady) return;
    webViewRef.current?.injectJavaScript(
      `if (window.__setHighlights) window.__setHighlights(${JSON.stringify(highlights)}); true;`
    );
  }, [highlights, webViewReady]);

  useEffect(() => {
    if (!webViewReady) return;
    webViewRef.current?.injectJavaScript(`
      if (document.body) document.body.style.backgroundColor = ${JSON.stringify(palette.bg)};
      true;
    `);
  }, [palette.bg, webViewReady]);

  const isLoading = !webViewReady || loadProgress < 1;

  const goToPage = useCallback((page: number) => {
    webViewRef.current?.injectJavaScript(
      `if (window.renderPage) window.renderPage(${page}); true;`
    );
  }, []);

  useEffect(() => {
    return subscribePageNavigation((cmd) => {
      if (cmd.bookId !== book.id) return;
      const total = Math.max(1, totalPagesRef.current || 1);
      const next = Math.max(1, Math.min(total, currentPageRef.current + (cmd.direction === 'next' ? 1 : -1)));
      if (next !== currentPageRef.current) {
        currentPageRef.current = next;
        setCurrentPage(next);
        goToPage(next);
      }
    });
  }, [book.id, goToPage]);

  /**
   * Streams the file into the page.
   *
   * Each chunk is read with an explicit position and length, so RN never holds a
   * base64 string of the whole publication; the page reassembles the bytes into a
   * preallocated buffer and only calls `getDocument` once the last chunk lands.
   */
  const transferDocument = useCallback(async () => {
    const info = await FileSystem.getInfoAsync(bookPath);
    if (!info.exists || info.size === undefined || info.size <= 0) {
      throw new Error('PDF file could not be read or is empty.');
    }
    if (info.size > LARGE_FILE_WARNING_BYTES) {
      logger.warn(TAG, `Large PDF (${Math.round(info.size / 1024 / 1024)}MB) may be slow to open`);
    }

    const bytesPerChunk = Math.floor((CHUNK_BASE64_CHARS / 4) * 3);
    const totalChunks = Math.ceil(info.size / bytesPerChunk);
    for (let index = 0; index < totalChunks; index++) {
      const position = index * bytesPerChunk;
      const length = Math.min(bytesPerChunk, info.size - position);
      const chunk = await FileSystem.readAsStringAsync(bookPath, {
        encoding: FileSystem.EncodingType.Base64,
        position,
        length,
      });
      if (!chunk) throw new Error(`Failed reading PDF at byte ${position}.`);
      webViewRef.current?.injectJavaScript(
        `window.__pdfChunk(${index}, ${totalChunks}, ${JSON.stringify(chunk)}); true;`
      );
      setLoadProgress((index + 1) / totalChunks);
    }
  }, [bookPath]);

  const handleRetry = useCallback(() => {
    setRenderError(null);
    setLoadProgress(0);
    webViewReadyRef.current = false;
    setWebViewReady(false);
    pendingPageRef.current = null;
    setAttempt((value) => value + 1);
  }, []);

  /**
   * Pushes the current viewport to the page.
   *
   * Insets are stable (see useStableInsets), so toggling the reader controls does
   * not change this and cannot trigger a re-render; a rotation does, and the page
   * re-rasterises the current page at the new size.
   */
  const pushLayout = useCallback(() => {
    webViewRef.current?.injectJavaScript(
      `if (typeof window.__setLayout === 'function') window.__setLayout(${JSON.stringify({
        w: windowWidth,
        h: windowHeight,
        top: insets.top,
        bottom: insets.bottom,
        fit: fitModeRef.current,
      })}); true;`
    );
  }, [windowWidth, windowHeight, insets.top, insets.bottom]);

  // Document the page count once pdf.js has the file, then persist it: import
  // cannot know it without reading the whole file.
  useEffect(() => {
    if (!renderError) return;
    setLoadProgress(0);
  }, [renderError]);

  const handleMessage = useCallback(
    (event: any) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        switch (data.type) {
          case 'ready':
            if (webViewReadyRef.current) return;
            webViewReadyRef.current = true;
            setWebViewReady(true);
            pushLayout();
            void transferDocument().catch((err: any) => {
              logger.error(TAG, `Error streaming PDF: ${bookPath}`, err);
              setRenderError(err?.message || 'Failed to load PDF file.');
            });
            break;

          case 'meta': {
            setTotalPages(data.numPages);
            totalPagesRef.current = data.numPages;
            if (data.numPages > 0) {
              onTotalPagesLoaded?.(data.numPages);
              const pending = pendingPageRef.current;
              if (pending != null) {
                pendingPageRef.current = null;
                goToPage(pending);
              }
            }
            if (Array.isArray(data.toc)) onTOCLoaded?.(data.toc);
            break;
          }

          case 'pageChange':
            setCurrentPage(data.page);
            currentPageRef.current = data.page;
            onProgressChange(
              Math.round((data.page / Math.max(1, data.numPages)) * 100),
              `page:${data.page}`,
              `Page ${data.page} of ${data.numPages}`
            );
            break;

          case 'needsPassword':
            setPasswordDraft('');
            setPasswordPrompt(true);
            break;

          case 'searchResults':
            searchResultsRef.current = data.results || [];
            setSearchCount(searchResultsRef.current.length);
            onSearchResults?.(searchResultsRef.current);
            break;

          case 'selection':
            onSelectionChange?.(data.payload);
            break;

          case 'contentText':
            onContentTextChange?.(data.text || '');
            break;

          case 'error':
            logger.error(TAG, `pdf.js reported: ${data.message}`);
            setRenderError(data.message);
            break;

          case 'tap': {
            const action = resolveTapZoneAction(Number(data.xRatio) || 0.5, 1, {
              enabled: settings.tapZonesEnabled,
              swapped: settings.tapZonesSwapped,
              widthPercent: settings.tapZoneWidthPercent,
              isScrolledFlow: settings.flow === 'scrolled',
              isZoomed: Boolean(data.zoomed),
            });
            if (action === 'prev') {
              const prev = Math.max(1, currentPageRef.current - 1);
              if (prev !== currentPageRef.current) {
                currentPageRef.current = prev;
                setCurrentPage(prev);
                goToPage(prev);
              }
            } else if (action === 'next') {
              const total = Math.max(1, totalPagesRef.current || 1);
              const next = Math.min(total, currentPageRef.current + 1);
              if (next !== currentPageRef.current) {
                currentPageRef.current = next;
                setCurrentPage(next);
                goToPage(next);
              }
            } else {
              onToggleControls();
            }
            break;
          }
        }
      } catch {
        // A malformed message is not worth tearing the reader down for.
      }
    },
    [goToPage, onProgressChange, onSearchResults, onSelectionChange, onContentTextChange, onTOCLoaded, onTotalPagesLoaded, onToggleControls, pushLayout, transferDocument, bookPath, settings.flow, settings.tapZonesEnabled, settings.tapZonesSwapped, settings.tapZoneWidthPercent]
  );

  // Jump to the requested page once the document is open.
  useEffect(() => {
    if (!targetCfi) return;
    const page = parseInt(targetCfi.replace(/^page[:_]/, ''), 10);
    if (Number.isNaN(page) || page < 1) return;
    if (totalPages > 0) goToPage(page);
    else pendingPageRef.current = page;
  }, [targetCfi, totalPages, goToPage]);

  // Search is executed in the page, in batches, and cancelled by a new query.
  useEffect(() => {
    const query = (searchQuery || '').trim();
    if (!query || !webViewReady) {
      if (!query && searchCount > 0) setSearchCount(0);
      return;
    }
    webViewRef.current?.injectJavaScript(
      `if (window.__search) window.__search(${JSON.stringify(query)}); true;`
    );
  }, [searchQuery, webViewReady, searchCount]);

  const setFitModeForBook = useCallback(
    (mode: FitMode) => {
      setFitMode(mode);
      void updateBook({ ...book, metadata: { ...(book.metadata || {}), pdfFit: mode } }).catch((err) => {
        logger.warn(TAG, 'Could not save PDF fit preference', err);
      });
      // The page re-rasterises at the new fit; the document itself is untouched.
      webViewRef.current?.injectJavaScript(`window.__refit(); true;`);
    },
    [book, updateBook]
  );

  const providePassword = useCallback((password: string) => {
    setPasswordPrompt(false);
    webViewRef.current?.injectJavaScript(
      `window.__password(${JSON.stringify(password)}); true;`
    );
  }, []);

  // Reader controls do not change these: stable insets plus a stable window size
  // mean toggling the chrome cannot re-render the page.
  const pdfViewerHtml = useMemo(() => {
    const scriptNonce = createReaderNonce();
    const rawViewerHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=0.75, maximum-scale=4.0, user-scalable=yes">
  ${readerScript(
    `
    window.onerror = function(msg, url, line, col, err) {
      if (msg === 'Script error.' && !line) return;
      try {
        var details = (err && err.stack) ? err.stack : (String(msg) + ' (' + line + ':' + col + ')');
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: details }));
      } catch (e) {}
    };
    // Polyfills for older Android System WebView (Chrome 80-92)
    (function() {
      function defNonEnum(proto, name, fn) {
        if (!proto[name]) {
          Object.defineProperty(proto, name, {
            value: fn,
            writable: true,
            configurable: true,
            enumerable: false,
          });
        }
      }
      function at(n) {
        n = Math.trunc(n) || 0;
        if (n < 0) n += this.length;
        if (n < 0 || n >= this.length) return undefined;
        return this[n];
      }
      defNonEnum(Array.prototype, 'at', at);
      defNonEnum(String.prototype, 'at', at);
      if (typeof Uint8Array !== 'undefined') {
        var TypedArray = Object.getPrototypeOf(Uint8Array.prototype);
        if (TypedArray) defNonEnum(TypedArray, 'at', at);
      }
      if (!Object.hasOwn) {
        Object.defineProperty(Object, 'hasOwn', {
          value: function(obj, prop) {
            return Object.prototype.hasOwnProperty.call(obj, prop);
          },
          writable: true,
          configurable: true,
          enumerable: false,
        });
      }
      if (!Promise.withResolvers) {
        Object.defineProperty(Promise, 'withResolvers', {
          value: function() {
            var a, b;
            var p = new Promise(function(resolve, reject) {
              a = resolve;
              b = reject;
            });
            return { promise: p, resolve: a, reject: b };
          },
          writable: true,
          configurable: true,
          enumerable: false,
        });
      }
      defNonEnum(Array.prototype, 'toReversed', function() {
        return this.slice().reverse();
      });
      defNonEnum(Array.prototype, 'toSorted', function(compareFn) {
        return this.slice().sort(compareFn);
      });
      defNonEnum(Array.prototype, 'toSpliced', function() {
        var arr = this.slice();
        Array.prototype.splice.apply(arr, arguments);
        return arr;
      });
      defNonEnum(Array.prototype, 'findLast', function(predicate, thisArg) {
        for (var i = this.length - 1; i >= 0; i--) {
          if (predicate.call(thisArg, this[i], i, this)) return this[i];
        }
        return undefined;
      });
      if (typeof window.structuredClone === 'undefined') {
        function cloneValue(val, seen) {
          if (val === null || typeof val !== 'object') return val;
          if (val instanceof ArrayBuffer) return val.slice(0);
          if (ArrayBuffer.isView(val)) {
            return new val.constructor(val.buffer.slice(0), val.byteOffset, val.length);
          }
          if (val instanceof Date) return new Date(val.getTime());
          if (val instanceof RegExp) return new RegExp(val.source, val.flags);
          if (seen.has(val)) return seen.get(val);
          if (Array.isArray(val)) {
            var arr = [];
            seen.set(val, arr);
            for (var i = 0; i < val.length; i++) arr[i] = cloneValue(val[i], seen);
            return arr;
          }
          if (val instanceof Map) {
            var map = new Map();
            seen.set(val, map);
            val.forEach(function(v, k) { map.set(cloneValue(k, seen), cloneValue(v, seen)); });
            return map;
          }
          if (val instanceof Set) {
            var set = new Set();
            seen.set(val, set);
            val.forEach(function(v) { set.add(cloneValue(v, seen)); });
            return set;
          }
          var copy = Object.create(Object.getPrototypeOf(val));
          seen.set(val, copy);
          for (var key in val) {
            if (Object.prototype.hasOwnProperty.call(val, key)) {
              copy[key] = cloneValue(val[key], seen);
            }
          }
          return copy;
        }
        window.structuredClone = function(val) {
          return cloneValue(val, new Map());
        };
      }
    })();
  `,
    scriptNonce
  )}
  ${readerScript(
    `
    try {
      (function(){\n` + getPdfjsInlineAssets().source + `\n}).call(window);
    } catch (e) { console.error('PDFJS_SOURCE init error:', e); }
  `,
    scriptNonce
  )}
  ${readerScript(
    `
    try {
      (function(){\n` + getPdfjsInlineAssets().worker + `\n}).call(window);
    } catch (e) { console.error('PDFJS_WORKER init error:', e); }
  `,
    scriptNonce
  )}
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0; padding: 0;
      background-color: ${palette.bg};
      min-height: 100vh;
      overflow-x: auto; overflow-y: auto;
      display: flex; flex-direction: column; align-items: center;
      touch-action: pan-x pan-y pinch-zoom;
    }
    #canvas-container {
      display: flex; flex-direction: column; align-items: center;
      gap: 14px;
      position: relative;
      width: 100%; min-height: 100vh;
      padding: 16px 8px 48px 8px;
      transform-origin: center top;
      transition: transform 0.1s ease-out;
    }
    .pdf-page-slot {
      position: relative;
      background-color: #FFFFFF;
      box-shadow: 0 4px 20px rgba(0,0,0,0.28);
      border-radius: 3px;
      overflow: hidden;
      flex-shrink: 0;
    }
    canvas.pdf-canvas {
      display: block;
      background-color: #FFFFFF;
    }
    .pdf-text-layer {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      overflow: hidden; opacity: 1; line-height: 1; z-index: 1;
      -webkit-text-size-adjust: none; text-size-adjust: none;
      user-select: text; -webkit-user-select: text; touch-action: auto;
    }
    .pdf-annotation-layer {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      overflow: hidden; z-index: 0; pointer-events: none;
    }
    .pdf-annotation-layer .pdf-saved-highlight {
      position: absolute; pointer-events: none; border-radius: 2px; opacity: .42;
    }
    .pdf-link-layer {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      overflow: hidden; z-index: 2; pointer-events: none;
    }
    .pdf-link-layer a { position: absolute; display: block; pointer-events: auto; background: transparent; }
    .pdf-text-layer span, .pdf-text-layer br {
      color: transparent; position: absolute; white-space: pre; cursor: text;
      transform-origin: 0% 0%;
    }
    .pdf-text-layer .markedContent { top: 0; height: 0; }
    .pdf-text-layer span.lirune-search-hit { background: rgba(255, 210, 0, .45); }
  </style>
</head>
<body>
  <div id="canvas-container"></div>

  ${readerScript(
    `
    try {
      if (window.pdfjsWorker && window.pdfjsWorker.WorkerMessageHandler) {
        try { pdfjsLib.PDFWorker._mainThreadWorkerMessageHandler = window.pdfjsWorker.WorkerMessageHandler; } catch (e) {}
      }
      if (window.pdfjsLib) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = '';
      }
    } catch (e) { console.error('PDF setup error:', e); }

    var MAX_CANVAS_PIXELS = ${MAX_CANVAS_PIXELS};
    var MAX_RENDERED_SLOTS = 7;
    var CHUNK_SIZE = ${Math.floor((CHUNK_BASE64_CHARS / 4) * 3)};

    var pdfDoc = null;
    var pageNum = 1;
    var container = document.getElementById('canvas-container');
    var savedHighlights = [];
    var currentSearchQuery = '';
    var renderQueue = [];
    var isRenderingSlot = false;
    var slotObserver = null;
    var slotStates = {};
    var textLayersByPage = {};
    var currentZoom = 1.0;
    var bakedZoom = 1.0;
    var panX = 0;
    var panY = 0;
    var scrollProgrammaticLockUntil = 0;
    var lastReportedScrollPage = 0;
    var scrollRaf = 0;
    var defaultPageRatio = 1.414;
    var layout = { w: window.innerWidth || 360, h: window.innerHeight || 640, top: 0, bottom: 0, fit: 'width' };
    var chunks = [];
    var chunkCount = 0;
    var chunkBytes = null;
    var pendingPassword = '';
    var searchToken = 0;

    function post(message) {
      if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
        window.ReactNativeWebView.postMessage(JSON.stringify(message));
      } else {
        var retries = 0;
        var timer = setInterval(function() {
          retries++;
          if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
            clearInterval(timer);
            window.ReactNativeWebView.postMessage(JSON.stringify(message));
          } else if (retries > 60) {
            clearInterval(timer);
          }
        }, 50);
      }
    }

    window.__notifyReady = function() {
      post({ type: 'ready' });
    };

    function base64ToBytes(base64) {
      var raw = atob(base64);
      var out = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out;
    }

    /** Receives one slice of the document; opens it once the last one arrives. */
    window.__pdfChunk = function (index, total, base64) {
      if (index === 0) {
        chunkCount = total;
        chunks = new Array(total);
        chunkBytes = null;
      }
      if (!chunks || total !== chunkCount) return;
      chunks[index] = base64;
      for (var i = 0; i < total; i++) if (!chunks[i]) return;

      var byteLength = 0;
      for (var j = 0; j < total; j++) byteLength += Math.floor((chunks[j].length / 4) * 3);
      chunkBytes = new Uint8Array(byteLength);
      var offset = 0;
      for (var k = 0; k < total; k++) {
        var part = base64ToBytes(chunks[k]);
        chunkBytes.set(part, offset);
        offset += part.length;
      }
      chunks = [];
      openDocument(pendingPassword);
    };

    function openDocument(password) {
      var options = { data: chunkBytes, isEvalSupported: false, disableAutoFetch: true, disableStream: true };
      if (password) options.password = password;
      var loadingTask = pdfjsLib.getDocument(options);
      var docPromise = (loadingTask && typeof loadingTask.then === 'function')
        ? loadingTask
        : (loadingTask && loadingTask.promise ? loadingTask.promise : Promise.resolve(loadingTask));
      docPromise.then(function (doc) {
        pdfDoc = doc;
        var toc = [];
        if (typeof doc.getOutline === 'function') {
          doc.getOutline().then(function (outline) {
            Promise.all((outline || []).slice(0, 400).map(function (item, index) {
              var label = typeof item.title === 'string' ? item.title : '';
              if (!label) return null;
              var dest = typeof item.dest === 'string' ? null : item.dest;
              var resolve = dest
                ? doc.getDestination(dest).then(function (resolved) {
                    var ref = Array.isArray(resolved) ? resolved[0] : null;
                    return ref ? doc.getPageIndex(ref) : null;
                  }).catch(function () { return null; })
                : Promise.resolve(null);
              return resolve.then(function (pageIndex) {
                return {
                  id: 'pdf_toc_' + index,
                  label: label,
                  href: pageIndex === null || pageIndex === undefined ? undefined : 'page:' + (pageIndex + 1),
                };
              });
            })).then(function (items) {
              toc = items.filter(Boolean);
              post({ type: 'meta', numPages: doc.numPages, toc: toc });
            });
          }).catch(function () {
            post({ type: 'meta', numPages: doc.numPages, toc: toc });
          });
        } else {
          post({ type: 'meta', numPages: doc.numPages, toc: toc });
        }

        var initialPage = window.__pendingPage || 1;
        window.__pendingPage = null;
        buildScrollSlots(doc, initialPage);
      }).catch(function (err) {
        if (err && (err.name === 'PasswordException' || err.code === 1 || err.code === 2)) {
          post({ type: 'needsPassword' });
          return;
        }
        post({ type: 'error', message: (err && err.message) || 'Unable to open PDF document.' });
      });
    }

    window.__password = function (password) {
      pendingPassword = password || '';
      openDocument(pendingPassword);
    };

    function fitScale(page) {
      var base = page.getViewport({ scale: 1.0 });
      var padTop = Math.max(layout.top, 8) + 16;
      var padBottom = Math.max(layout.bottom, 8) + 48;
      var availW = Math.max(layout.w - 16, 240);
      var availH = Math.max(layout.h - padTop - padBottom, 240);
      return layout.fit === 'page'
        ? Math.min(availW / base.width, availH / base.height)
        : availW / base.width;
    }

    function applyContainerPadding() {
      container.style.paddingTop = (Math.max(layout.top, 8) + 16) + 'px';
      container.style.paddingBottom = (Math.max(layout.bottom, 8) + 48) + 'px';
    }

    function estimateSlotDimensions() {
      var availW = Math.max(layout.w - 16, 240);
      var availH = Math.max(layout.h - Math.max(layout.top, 8) - Math.max(layout.bottom, 8) - 64, 240);
      var w = availW;
      var h = Math.round(availW * defaultPageRatio);
      if (layout.fit === 'page' && h > availH) {
        h = availH;
        w = Math.round(h / defaultPageRatio);
      }
      return { w: Math.round(w * bakedZoom), h: Math.round(h * bakedZoom) };
    }

    function buildScrollSlots(doc, targetPage) {
      if (slotObserver) { slotObserver.disconnect(); slotObserver = null; }
      container.innerHTML = '';
      slotStates = {};
      textLayersByPage = {};
      renderQueue = [];
      applyContainerPadding();

      doc.getPage(1).then(function (p1) {
        var v1 = p1.getViewport({ scale: 1.0 });
        if (v1 && v1.width > 0) defaultPageRatio = v1.height / v1.width;
      }).catch(function () {}).finally(function () {
        var dims = estimateSlotDimensions();
        var frag = document.createDocumentFragment();
        for (var p = 1; p <= doc.numPages; p++) {
          var slot = document.createElement('div');
          slot.className = 'pdf-page-slot';
          slot.setAttribute('data-page', String(p));
          slot.style.width = dims.w + 'px';
          slot.style.height = dims.h + 'px';

          var ann = document.createElement('div');
          ann.className = 'pdf-annotation-layer';
          var txt = document.createElement('div');
          txt.className = 'pdf-text-layer textLayer';
          var lnk = document.createElement('div');
          lnk.className = 'pdf-link-layer';
          slot.appendChild(ann);
          slot.appendChild(txt);
          slot.appendChild(lnk);

          slotStates[p] = {
            slot: slot,
            ann: ann,
            txt: txt,
            lnk: lnk,
            renderedZoom: 0,
            lastTextSent: false,
          };
          frag.appendChild(slot);
        }
        container.appendChild(frag);

        if ('IntersectionObserver' in window) {
          slotObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
              if (!entry.isIntersecting) return;
              var num = parseInt(entry.target.getAttribute('data-page') || '0', 10);
              if (num > 0) enqueueSlotRender(num);
            });
          }, { rootMargin: '450px 0px' });
          for (var pIdx = 1; pIdx <= doc.numPages; pIdx++) {
            slotObserver.observe(slotStates[pIdx].slot);
          }
        }

        window.renderPage(targetPage || 1);
      });
    }

    function evictDistantSlots(centerPage) {
      var pages = Object.keys(slotStates);
      var activeCount = 0;
      for (var i = 0; i < pages.length; i++) {
        var st = slotStates[pages[i]];
        if (st && st.slot.querySelector('canvas.pdf-canvas')) activeCount++;
      }
      if (activeCount <= MAX_RENDERED_SLOTS) return;
      for (var j = 0; j < pages.length; j++) {
        var p = parseInt(pages[j], 10);
        if (Math.abs(p - centerPage) <= 3) continue;
        var s = slotStates[p];
        if (!s) continue;
        var c = s.slot.querySelector('canvas.pdf-canvas');
        if (c) {
          c.width = 0;
          c.height = 0;
          c.remove();
          s.renderedZoom = 0;
          s.txt.innerHTML = '';
          s.lnk.innerHTML = '';
        }
      }
    }

    function enqueueSlotRender(num, front) {
      if (!pdfDoc || num < 1 || num > pdfDoc.numPages) return;
      var st = slotStates[num];
      if (!st) return;
      if (Math.abs(st.renderedZoom - bakedZoom) < 0.01 && st.slot.querySelector('canvas.pdf-canvas')) return;
      var existingIdx = renderQueue.indexOf(num);
      if (existingIdx !== -1) {
        if (!front) return;
        renderQueue.splice(existingIdx, 1);
      }
      if (front) renderQueue.unshift(num);
      else renderQueue.push(num);
      pumpRenderQueue();
    }

    /**
     * Renders queued vertical slots one at a time.
     * pdf.js throws if a second render() starts on an un-settled task, so each
     * slot renders sequentially through the queue instead of cancelling tasks.
     */
    function pumpRenderQueue() {
      if (isRenderingSlot || renderQueue.length === 0 || !pdfDoc) return;
      var nextNum = renderQueue.shift();
      var st = slotStates[nextNum];
      if (!st) { pumpRenderQueue(); return; }
      if (Math.abs(st.renderedZoom - bakedZoom) < 0.01 && st.slot.querySelector('canvas.pdf-canvas')) {
        pumpRenderQueue();
        return;
      }

      isRenderingSlot = true;
      pdfDoc.getPage(nextNum).then(function (page) {
        var targetScale = fitScale(page) * bakedZoom;
        if (!isFinite(targetScale) || targetScale <= 0) targetScale = 1.0;

        var base = page.getViewport({ scale: targetScale });
        var dpr = Math.min(window.devicePixelRatio || 1, 3);
        var renderViewport = page.getViewport({ scale: targetScale * dpr });

        // A 4K page at dpr 3 is ~100 megapixels; Android refuses the texture and
        // the WebView dies with it.
        var pixels = renderViewport.width * renderViewport.height;
        if (pixels > MAX_CANVAS_PIXELS) {
          var scaleBack = Math.sqrt(MAX_CANVAS_PIXELS / pixels);
          renderViewport = page.getViewport({ scale: targetScale * dpr * scaleBack });
        }

        var wPx = Math.round(base.width);
        var hPx = Math.round(base.height);
        st.slot.style.width = wPx + 'px';
        st.slot.style.height = hPx + 'px';

        var existingCanvas = st.slot.querySelector('canvas.pdf-canvas');
        var slotCanvas = existingCanvas || document.createElement('canvas');
        slotCanvas.className = 'pdf-canvas';
        slotCanvas.width = Math.max(1, Math.round(renderViewport.width));
        slotCanvas.height = Math.max(1, Math.round(renderViewport.height));
        slotCanvas.style.width = wPx + 'px';
        slotCanvas.style.height = hPx + 'px';
        if (!existingCanvas) st.slot.insertBefore(slotCanvas, st.ann);

        st.txt.innerHTML = '';
        st.lnk.innerHTML = '';
        var slotCtx = slotCanvas.getContext('2d');
        var context = renderViewport === base ? { canvasContext: slotCtx, viewport: base } : { canvasContext: slotCtx, viewport: renderViewport };
        var slotRenderTask = page.render(context);
        var pageTextPromise = page.getTextContent().then(function (textContent) {
          if (!st.lastTextSent) {
            var words = [];
            for (var i = 0; i < textContent.items.length; i++) {
              if (textContent.items[i].str) words.push(textContent.items[i].str);
            }
            if (nextNum === pageNum) post({ type: 'contentText', text: words.join(' ') });
            st.lastTextSent = true;
          }
          if (typeof pdfjsLib.TextLayer === 'function') {
            var tlTask = new pdfjsLib.TextLayer({ textContentSource: textContent, container: st.txt, viewport: base });
            textLayersByPage[nextNum] = tlTask;
            return tlTask.render();
          }
        });
        var pageAnnotationsPromise = page.getAnnotations({ intent: 'display' }).then(function (annotations) {
          return Promise.all((annotations || []).filter(function (item) {
            return item.subtype === 'Link' && item.dest;
          }).map(function (item) {
            var destinationPromise = typeof item.dest === 'string'
              ? pdfDoc.getDestination(item.dest)
              : Promise.resolve(item.dest);
            return destinationPromise.then(function (destination) {
              var reference = Array.isArray(destination) ? destination[0] : null;
              if (!reference) return;
              return pdfDoc.getPageIndex(reference).then(function (pageIndex) {
                var coords = base.convertToViewportRectangle(item.rect);
                var left = Math.min(coords[0], coords[2]);
                var top = Math.min(coords[1], coords[3]);
                var anchor = document.createElement('a');
                anchor.href = '#page-' + (pageIndex + 1);
                anchor.setAttribute('aria-label', item.title || ('Go to page ' + (pageIndex + 1)));
                anchor.style.left = left + 'px';
                anchor.style.top = top + 'px';
                anchor.style.width = Math.abs(coords[2] - coords[0]) + 'px';
                anchor.style.height = Math.abs(coords[3] - coords[1]) + 'px';
                anchor.addEventListener('click', function (event) {
                  event.preventDefault();
                  event.stopPropagation();
                  window.renderPage(pageIndex + 1);
                });
                st.lnk.appendChild(anchor);
              });
            }).catch(function () {});
          }));
        }).catch(function () {});

        return Promise.all([slotRenderTask.promise, pageTextPromise, pageAnnotationsPromise]).then(function () {
          st.renderedZoom = bakedZoom;
          if (currentSearchQuery) applySearchHighlights();
          paintSavedHighlightsForPage(nextNum);
          evictDistantSlots(pageNum);
        });
      }).catch(function (err) {
        if (err && err.name === 'RenderingCancelledException') return;
        post({ type: 'error', message: (err && err.message) || 'Unable to render this page.' });
      }).finally(function () {
        isRenderingSlot = false;
        pumpRenderQueue();
      });
    }

    window.renderPage = function (num) {
      if (!pdfDoc) { window.__pendingPage = num; return; }
      pageNum = Math.max(1, Math.min(pdfDoc.numPages, num));
      lastReportedScrollPage = pageNum;
      var st = slotStates[pageNum];
      if (st && st.slot) {
        scrollProgrammaticLockUntil = Date.now() + 260;
        var topOffset = Math.max(layout.top, 8) + 12;
        var slotTop = st.slot.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
        window.scrollTo(0, Math.max(0, slotTop - topOffset));
      }
      enqueueSlotRender(pageNum, true);
      if (pageNum + 1 <= pdfDoc.numPages) enqueueSlotRender(pageNum + 1);
      if (pageNum - 1 >= 1) enqueueSlotRender(pageNum - 1);
      post({ type: 'pageChange', page: pageNum, numPages: pdfDoc.numPages });
    };

    window.addEventListener('scroll', function () {
      if (!pdfDoc || Date.now() < scrollProgrammaticLockUntil) return;
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(function () {
        scrollRaf = 0;
        if (!pdfDoc) return;
        var vh = window.innerHeight || 640;
        var midY = vh * 0.42;
        var bestPage = pageNum;
        var bestDist = Infinity;
        for (var p = 1; p <= pdfDoc.numPages; p++) {
          var s = slotStates[p];
          if (!s) continue;
          var r = s.slot.getBoundingClientRect();
          if (r.bottom < -200 || r.top > vh + 200) continue;
          var center = (r.top + r.bottom) * 0.5;
          var d = Math.abs(center - midY);
          if (d < bestDist) {
            bestDist = d;
            bestPage = p;
          }
        }
        if (bestPage !== lastReportedScrollPage) {
          pageNum = bestPage;
          lastReportedScrollPage = bestPage;
          post({ type: 'pageChange', page: bestPage, numPages: pdfDoc.numPages });
        }
        enqueueSlotRender(bestPage, true);
        if (bestPage + 1 <= pdfDoc.numPages) enqueueSlotRender(bestPage + 1);
        if (bestPage - 1 >= 1) enqueueSlotRender(bestPage - 1);
      });
    }, { passive: true });

    function applySearchHighlights() {
      var query = (currentSearchQuery || '').trim().toLowerCase();
      var spans = container.querySelectorAll('.pdf-text-layer span');
      for (var i = 0; i < spans.length; i++) {
        spans[i].classList.toggle('lirune-search-hit', !!query && spans[i].textContent.toLowerCase().indexOf(query) !== -1);
      }
    }

    window.__setHighlights = function (highlights) {
      savedHighlights = Array.isArray(highlights) ? highlights : [];
      paintSavedHighlights();
    };

    function paintSavedHighlightsForPage(targetPage) {
      var st = slotStates[targetPage];
      if (!st || !st.ann) return;
      st.ann.innerHTML = '';
      var prefix = 'page:' + targetPage + '#rect=';
      savedHighlights.forEach(function (highlight) {
        var locator = String(highlight.cfiRange || '');
        if (locator.indexOf(prefix) !== 0) return;
        var values = locator.slice(prefix.length).split(',').map(Number);
        if (values.length !== 4 || values.some(function (value) { return !isFinite(value); })) return;
        var rect = document.createElement('div');
        rect.className = 'pdf-saved-highlight';
        rect.style.left = (values[0] * 100) + '%';
        rect.style.top = (values[1] * 100) + '%';
        rect.style.width = (Math.max(0, values[2]) * 100) + '%';
        rect.style.height = (Math.max(0, values[3]) * 100) + '%';
        rect.style.backgroundColor = /^#[0-9a-f]{3,8}$/i.test(highlight.color) ? highlight.color : ${JSON.stringify(DEFAULT_HIGHLIGHT_COLOR)};
        st.ann.appendChild(rect);
      });
    }

    function paintSavedHighlights() {
      Object.keys(slotStates).forEach(function (key) {
        paintSavedHighlightsForPage(parseInt(key, 10));
      });
    }

    document.addEventListener('selectionchange', function () {
      var selection = window.getSelection();
      var selected = selection ? String(selection).trim() : '';
      if (!selected || !selection.rangeCount) return;
      var range = selection.getRangeAt(0);
      var node = range.startContainer && range.startContainer.nodeType === 1
        ? range.startContainer
        : (range.startContainer ? range.startContainer.parentElement : null);
      var slotEl = node && node.closest ? node.closest('.pdf-page-slot') : null;
      var slotLayer = node && node.closest ? node.closest('.pdf-text-layer') : null;
      if (!slotEl || !slotLayer) return;
      var selPage = parseInt(slotEl.getAttribute('data-page') || String(pageNum), 10) || pageNum;
      var rect = range.getBoundingClientRect();
      var pageRect = slotLayer.getBoundingClientRect();
      var box = {
        x: Math.max(0, (rect.left - pageRect.left) / Math.max(1, pageRect.width)),
        y: Math.max(0, (rect.top - pageRect.top) / Math.max(1, pageRect.height)),
        w: Math.min(1, rect.width / Math.max(1, pageRect.width)),
        h: Math.min(1, rect.height / Math.max(1, pageRect.height))
      };
      post({ type: 'selection', payload: {
        text: selected,
        top: (selPage - 1 + box.y) / Math.max(1, pdfDoc ? pdfDoc.numPages : 1),
        locator: 'page:' + selPage + '#rect=' + [box.x, box.y, box.w, box.h].map(function (v) { return v.toFixed(5); }).join(',')
      } });
    });

    /** Re-rasterises all visible slots after a resize or a fit-mode change. */
    window.__refit = function () {
      currentZoom = 1.0;
      bakedZoom = 1.0;
      panX = 0;
      panY = 0;
      container.style.transform = 'scale(1)';
      if (pdfDoc) buildScrollSlots(pdfDoc, pageNum);
    };

    window.__setLayout = function (next) {
      var changed =
        next.w !== layout.w || next.h !== layout.h || next.top !== layout.top ||
        next.bottom !== layout.bottom || next.fit !== layout.fit;
      layout = next;
      if (changed) window.__refit();
    };

    /** Background page-by-page search; hard cap so a huge PDF cannot hang the page. */
    window.__search = function (query) {
      if (!pdfDoc) return;
      currentSearchQuery = query || '';
      applySearchHighlights();
      var token = ++searchToken;
      var needle = query.toLowerCase();
      var results = [];
      var MAX_RESULTS = 500;
      var page = 1;

      function scanBatch() {
        if (token !== searchToken || results.length >= MAX_RESULTS) return;
        var budget = 5;
        function next() {
          if (token !== searchToken || results.length >= MAX_RESULTS || page > pdfDoc.numPages) {
            post({ type: 'searchResults', results: results });
            return;
          }
          var current = page++;
          pdfDoc.getPage(current).then(function (pdfPage) {
            return pdfPage.getTextContent();
          }).then(function (text) {
            if (token !== searchToken) return;
            var content = '';
            for (var i = 0; i < text.items.length; i++) content += text.items[i].str + ' ';
            var lower = content.toLowerCase();
            var from = 0;
            while (results.length < MAX_RESULTS) {
              var at = lower.indexOf(needle, from);
              if (at === -1) break;
              results.push({
                cfi: 'page:' + current,
                label: 'Page ' + current,
                excerpt: content.substr(Math.max(0, at - 40), needle.length + 80).trim(),
              });
              from = at + needle.length;
            }
            if (--budget > 0) next();
            else setTimeout(next, 0);
          }).catch(function () {
            if (--budget > 0) next();
            else setTimeout(next, 0);
          });
        }
        next();
      }

      post({ type: 'searchResults', results: [] });
      setTimeout(scanBatch, 0);
    };

    /* Touch: pan while zoomed, pinch to re-render sharp, tap to turn. */
    var touchStartX = 0, touchStartY = 0, touchStartTime = 0;
    var startPanX = 0, startPanY = 0;
    var initialPinchDistance = 0, initialZoom = 1.0;
    var pinchActive = false;

    function applyTransform() {
      container.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + currentZoom + ')';
    }

    document.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) {
        var dx = e.touches[0].clientX - e.touches[1].clientX;
        var dy = e.touches[0].clientY - e.touches[1].clientY;
        initialPinchDistance = Math.hypot(dx, dy);
        initialZoom = currentZoom;
        pinchActive = true;
      } else if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
        startPanX = panX;
        startPanY = panY;
      }
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2 && initialPinchDistance > 10) {
        var dx = e.touches[0].clientX - e.touches[1].clientX;
        var dy = e.touches[0].clientY - e.touches[1].clientY;
        var dist = Math.hypot(dx, dy);
        currentZoom = Math.max(1.0, Math.min(4.0, initialZoom * (dist / initialPinchDistance)));
        applyTransform();
      } else if (e.touches.length === 1 && currentZoom > 1.01) {
        panX = startPanX + (e.touches[0].clientX - touchStartX);
        panY = startPanY + (e.touches[0].clientY - touchStartY);
        applyTransform();
      }
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (pinchActive) {
        pinchActive = false;
        initialPinchDistance = 0;
        // A CSS transform scales the already-rasterised canvas, so it goes blurry
        // after a pinch: bake the zoom into the render instead and reset the CSS.
        var zoomToBake = currentZoom;
        currentZoom = 1.0;
        panX = 0;
        panY = 0;
        applyTransform();
        if (pdfDoc && zoomToBake > 1.01) {
          bakedZoom = Math.min(4.0, Math.max(1.0, zoomToBake));
          Object.keys(slotStates).forEach(function (k) { slotStates[k].renderedZoom = 0; });
          enqueueSlotRender(pageNum, true);
          if (pageNum + 1 <= pdfDoc.numPages) enqueueSlotRender(pageNum + 1);
          if (pageNum - 1 >= 1) enqueueSlotRender(pageNum - 1);
        } else if (pdfDoc && bakedZoom > 1.01 && zoomToBake <= 1.01) {
          bakedZoom = 1.0;
          buildScrollSlots(pdfDoc, pageNum);
        }
        return;
      }
      if (e.changedTouches.length !== 1) return;
      var deltaX = e.changedTouches[0].clientX - touchStartX;
      var deltaY = e.changedTouches[0].clientY - touchStartY;
      var elapsed = Date.now() - touchStartTime;
      if (Math.abs(deltaX) < 15 && Math.abs(deltaY) < 15 && elapsed < 350) {
        var tgt = e.target;
        while (tgt && tgt.nodeType === 1) {
          var tTag = tgt.tagName;
          if (tTag === 'A' || tTag === 'BUTTON' || tTag === 'INPUT' || tgt.getAttribute('role') === 'button') return;
          tgt = tgt.parentElement;
        }
        var pdfSel = window.getSelection ? window.getSelection() : null;
        if (pdfSel && String(pdfSel.toString() || '').trim().length > 0) return;
        post({ type: 'tap', xRatio: e.changedTouches[0].clientX / (window.innerWidth || 360), zoomed: currentZoom > 1.05 || bakedZoom > 1.05 });
      }
    }, { passive: true });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (pdfDoc) buildScrollSlots(pdfDoc, pageNum);
      }, 180);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (pdfDoc) buildScrollSlots(pdfDoc, pageNum); }, 250);
    });

    // The host is told the page exists before any bytes arrive.
    post({ type: 'ready' });
  `,
    scriptNonce
  )}
</body>
</html>
  `;
    return withReaderCsp(rawViewerHtml, scriptNonce);
  }, [palette.bg]);

  if (renderError) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.bg, padding: 32 }]}>
        <Text style={[styles.errorTitle, { color: palette.text }]}>Unable to Render PDF</Text>
        <Text style={[styles.errorMessage, { color: palette.muted }]}>{renderError}</Text>
        <TouchableOpacity
          style={[styles.retryButton, { borderColor: palette.border }]}
          onPress={handleRetry}
          activeOpacity={0.7}
        >
          <Text style={[styles.retryText, { color: palette.link }]}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <WebView
        key={`pdf-${book.id}-${attempt}-${recovery.reloadKey}`}
        ref={webViewRef}
        {...READER_WEBVIEW_PROPS}
        {...recovery.recoveryProps}
        source={{ html: pdfViewerHtml, baseUrl: 'about:blank' }}
        style={{ backgroundColor: palette.bg }}
        onMessage={handleMessage}
        onLoadEnd={() => {
          pushLayout();
          webViewRef.current?.injectJavaScript(`
            if (typeof window.__notifyReady === 'function') {
              window.__notifyReady();
            } else if (typeof post === 'function') {
              post({ type: 'ready' });
            }
            true;
          `);
        }}
        scrollEnabled={true}
        scalesPageToFit={false}
      />

      {isLoading && (
        <View style={[styles.loadingOverlay, { backgroundColor: palette.bg }]}>
          <ActivityIndicator size="small" color={palette.link} />
          <Text style={[styles.loadingText, { color: palette.muted }]}>Opening book...</Text>
        </View>
      )}

      {passwordPrompt && (
        <View style={[styles.passwordOverlay, { backgroundColor: palette.bg }]}>
          <Text style={[styles.errorTitle, { color: palette.text }]}>Password required</Text>
          <Text style={[styles.errorMessage, { color: palette.muted }]}>
            This PDF is encrypted. Enter its password to open it.
          </Text>
          <TextInput
            value={passwordDraft}
            onChangeText={setPasswordDraft}
            placeholder="PDF password"
            placeholderTextColor={palette.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.passwordInput, { color: palette.text, borderColor: palette.border }]}
          />
          <TouchableOpacity
            style={[styles.retryButton, { borderColor: palette.border }]}
            onPress={() => providePassword(passwordDraft)}
          >
            <Text style={[styles.retryText, { color: palette.link }]}>Open</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Floating page indicator and fit mode */}
      <View style={[styles.floatingBar, { bottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Text style={styles.floatingPageText}>
          {currentPage} / {Math.max(1, totalPages)}
          {searchCount > 0 ? `  ·  ${searchCount} match${searchCount === 1 ? '' : 'es'}` : ''}
        </Text>
        <TouchableOpacity
          onPress={() => setFitModeForBook(fitMode === 'width' ? 'page' : 'width')}
          activeOpacity={0.7}
          style={styles.fitButton}
        >
          <Text style={styles.fitButtonText}>{fitMode === 'width' ? 'Fit page' : 'Fit width'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setIsSigningOpen(true)}
          activeOpacity={0.7}
          style={[styles.fitButton, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}
          accessibilityRole="button"
          accessibilityLabel="Sign PDF"
        >
          <Ionicons name="create-outline" size={14} color="#FFFFFF" />
          <Text style={styles.fitButtonText}>Sign PDF</Text>
        </TouchableOpacity>
      </View>
      <PdfSigningModal
        visible={isSigningOpen}
        book={book}
        sourceUri={bookPath}
        currentPage={currentPage}
        totalPages={totalPages}
        onClose={() => setIsSigningOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: { marginTop: 12, fontSize: 14 },
  errorTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center', marginBottom: 8 },
  errorMessage: { fontSize: 14, textAlign: 'center', lineHeight: 20, maxWidth: 320 },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  retryText: { fontSize: 14, fontWeight: '600' },
  passwordOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  passwordRow: { flexDirection: 'row', gap: 12 },
  passwordInput: {
    marginTop: 16,
    width: 260,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 15,
  },
  floatingBar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 5,
    borderRadius: 14,
  },
  floatingPageText: { color: 'rgba(255, 255, 255, 0.92)', fontSize: 12, fontWeight: '600' },
  fitButton: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  fitButtonText: { color: 'rgba(255, 255, 255, 0.92)', fontSize: 11.5, fontWeight: '600' },
});
