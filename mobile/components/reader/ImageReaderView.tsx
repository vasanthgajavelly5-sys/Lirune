/**
 * Lirune Reader Mobile — Standalone Image Reader View Component
 * Supports JPG, PNG, WEBP, TIFF (multi-page via UTIF), BMP, GIF, AVIF (native + Chromium WebView fallback), SVG, HEIC/HEIF.
 * Provides pinch-to-zoom, pan, multi-page TIFF controls, theme background, and controls toggle.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  PanResponder,
  useWindowDimensions,
  Text,
  TouchableOpacity,
} from 'react-native';
import { GestureDetector, usePinchGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Book, ReaderSettings } from '@/models/Book';
import { READER_THEMES } from '@/theme/Colors';
import { fileStorage, toFileUri } from '@/services/storage/FileStorage';
import { logger } from '@/utils/logger';
import {
  READER_WEBVIEW_PROPS,
  allowReaderNavigation,
  createReaderNonce,
  readerScript,
  withReaderCsp,
} from '@/services/security/webviewPolicy';
import { sanitizeHtml } from '@/services/security/sanitizeHtml';
import { decodeTiffPageFromIfds, inspectTiffBuffer } from '@/services/image/tiffDecoder';
import type { TiffIfd } from '@/services/image/utif';

const TAG = 'ImageReaderView';
const TAP_SLOP = 12;
const MAX_AVIF_FALLBACK_BYTES = 24 * 1024 * 1024;

interface ImageReaderViewProps {
  book: Book;
  settings: ReaderSettings;
  onToggleControls: () => void;
  onProgressChange?: (percent: number, cfi?: string, chapter?: string) => void;
}

export function ImageReaderView({
  book,
  settings,
  onToggleControls,
  onProgressChange,
}: ImageReaderViewProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);
  const [avifFallbackHtml, setAvifFallbackHtml] = useState<string | null>(null);
  const [tiffPageIndex, setTiffPageIndex] = useState(0);
  const [tiffPageCount, setTiffPageCount] = useState(1);

  const tiffBufferRef = useRef<{ bytes: Uint8Array; ifds: TiffIfd[] } | null>(null);
  const avifFallbackAttemptedRef = useRef(false);

  const palette = READER_THEMES[settings.theme] || READER_THEMES.night;
  const imageScale = useSharedValue(1);
  const imageX = useSharedValue(0);
  const imageY = useSharedValue(0);
  const pinchGesture = usePinchGesture({
    onUpdate: (event) => {
      imageScale.value = Math.max(1, Math.min(4, imageScale.value * event.scaleChange));
      if (imageScale.value === 1) {
        imageX.value = 0;
        imageY.value = 0;
      }
    },
  });
  const zoomStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: imageX.value },
      { translateY: imageY.value },
      { scale: imageScale.value },
    ],
  }));

  useEffect(() => {
    let active = true;
    tiffBufferRef.current = null;
    avifFallbackAttemptedRef.current = false;
    setAvifFallbackHtml(null);
    setTiffPageCount(1);
    setTiffPageIndex(0);

    async function loadImage() {
      try {
        setIsLoading(true);
        setLoadError(null);
        const rawPath = book.filePath || book.uri || '';
        const uri = toFileUri(rawPath);
        const lowerName = (book.originalName || rawPath).toLowerCase();
        const isTiff = book.format === 'tiff' || /\.tiff?$/i.test(lowerName);

        if (book.format === 'svg') {
          const source = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
          const strippedProlog = source
            .replace(/^\uFEFF?/, '')
            .replace(/<\?xml[\s\S]*?\?>\s*/gi, '')
            .replace(/<!DOCTYPE[\s\S]*?>\s*/gi, '');
          const sanitized = sanitizeHtml(strippedProlog).trim();
          const svgIdx = sanitized.search(/<svg[\s>]/i);
          if (svgIdx < 0) throw new Error('Invalid SVG document.');
          const cleanSvg = svgIdx > 0 ? sanitized.slice(svgIdx) : sanitized;
          if (active) {
            setSvgMarkup(cleanSvg);
            setImageUri(null);
            setIsLoading(false);
            onProgressChange?.(100, 'page:1', 'SVG Image');
          }
          return;
        }

        if (isTiff) {
          const arrayBuffer = await fileStorage.readAsArrayBuffer(uri);
          const bytes = new Uint8Array(arrayBuffer);
          const ifds = inspectTiffBuffer(bytes);
          const page0 = decodeTiffPageFromIfds(bytes, ifds, 0);
          if (!active) return;
          tiffBufferRef.current = { bytes, ifds };
          setTiffPageCount(ifds.length);
          setTiffPageIndex(0);
          setSvgMarkup(null);
          setImageUri(page0.pngDataUri);
          setIsLoading(false);
          const pct = Math.round((1 / ifds.length) * 100);
          onProgressChange?.(pct, `page:1/${ifds.length}`, ifds.length > 1 ? `TIFF Page 1 of ${ifds.length}` : 'TIFF Image');
          return;
        }

        if (active) {
          setSvgMarkup(null);
          setImageUri(uri);
          setIsLoading(false);
          onProgressChange?.(100, 'page:1', 'Image');
        }
      } catch (err: any) {
        logger.error(TAG, 'Failed to resolve image path', err);
        if (active) {
          setLoadError(err?.message || 'Failed to open image file.');
          setIsLoading(false);
        }
      }
    }
    loadImage();
    return () => {
      active = false;
      tiffBufferRef.current = null;
    };
  }, [book.filePath, book.uri, book.format, book.originalName, onProgressChange]);

  const handleTiffPageChange = useCallback(
    (nextIndex: number) => {
      const state = tiffBufferRef.current;
      if (!state || nextIndex < 0 || nextIndex >= state.ifds.length) return;
      try {
        const decoded = decodeTiffPageFromIfds(state.bytes, state.ifds, nextIndex);
        setTiffPageIndex(nextIndex);
        setImageUri(decoded.pngDataUri);
        imageScale.value = 1;
        imageX.value = 0;
        imageY.value = 0;
        const pct = Math.round(((nextIndex + 1) / state.ifds.length) * 100);
        onProgressChange?.(
          pct,
          `page:${nextIndex + 1}/${state.ifds.length}`,
          `TIFF Page ${nextIndex + 1} of ${state.ifds.length}`
        );
      } catch (err: any) {
        setLoadError(err?.message || 'Failed to decode TIFF page.');
      }
    },
    [imageScale, imageX, imageY, onProgressChange]
  );

  const tryAvifWebViewFallback = useCallback(async () => {
    if (avifFallbackAttemptedRef.current || !imageUri) return;
    avifFallbackAttemptedRef.current = true;
    try {
      const info = await FileSystem.getInfoAsync(imageUri);
      if (info.exists && typeof info.size === 'number' && info.size > MAX_AVIF_FALLBACK_BYTES) {
        setLoadError('AVIF image exceeds the 24 MB fallback limit on this Android OS version.');
        return;
      }
      const b64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const nonce = createReaderNonce();
      const script = readerScript(
        `
        (function(){
          var img = document.getElementById('avif-img');
          if (!img) return;
          img.addEventListener('load', function() {
            if (img.naturalWidth > 0) {
              window.ReactNativeWebView.postMessage('avif-ok');
            } else {
              window.ReactNativeWebView.postMessage('avif-fail');
            }
          });
          img.addEventListener('error', function() {
            window.ReactNativeWebView.postMessage('avif-fail');
          });
          document.body.addEventListener('click', function() {
            window.ReactNativeWebView.postMessage('toggle');
          });
        })();
        `,
        nonce
      );
      const html = withReaderCsp(
        `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=4.0,user-scalable=yes"></head><body style="margin:0;background:${palette.bg};min-height:100vh;display:flex;align-items:center;justify-content:center;overflow:auto"><img id="avif-img" src="data:image/avif;base64,${b64}" style="max-width:100vw;max-height:100vh;object-fit:contain"/>${script}</body></html>`,
        nonce
      );
      setAvifFallbackHtml(html);
    } catch (err) {
      logger.warn(TAG, 'AVIF WebView fallback failed', err);
      setLoadError('This AVIF image requires Android 12+ or an updated System WebView.');
    }
  }, [imageUri, palette.bg]);

  const handleWebViewMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const msg = event?.nativeEvent?.data;
      if (msg === 'avif-fail') {
        setAvifFallbackHtml(null);
        setLoadError('This AVIF image cannot be decoded on this Android version (requires Android 12+ or a newer System WebView).');
      } else if (msg === 'avif-ok') {
        onProgressChange?.(100, 'page:1', 'AVIF Image');
      } else {
        onToggleControls();
      }
    },
    [onProgressChange, onToggleControls]
  );

  const tapStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const gestureValuesRef = useRef({ imageScale, imageX, imageY });
  gestureValuesRef.current = { imageScale, imageX, imageY };
  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { imageX: curX, imageY: curY } = gestureValuesRef.current;
          tapStartRef.current = { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
          panStartRef.current = { x: curX.value, y: curY.value };
        },
        onPanResponderMove: (_, gesture) => {
          const { imageScale: curScale, imageX: curX, imageY: curY } = gestureValuesRef.current;
          if (curScale.value > 1) {
            curX.value = panStartRef.current.x + gesture.dx;
            curY.value = panStartRef.current.y + gesture.dy;
          }
        },
        onPanResponderRelease: (evt) => {
          const dx = Math.abs(evt.nativeEvent.pageX - tapStartRef.current.x);
          const dy = Math.abs(evt.nativeEvent.pageY - tapStartRef.current.y);
          if (dx < TAP_SLOP && dy < TAP_SLOP) {
            onToggleControls();
          }
        },
      }),
    [onToggleControls]
  );

  if (loadError) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <Text style={[styles.errorText, { color: palette.text }]}>{loadError}</Text>
      </View>
    );
  }

  if (avifFallbackHtml) {
    return (
      <View style={[styles.container, { backgroundColor: palette.bg }]}>
        <WebView
          source={{ html: avifFallbackHtml }}
          {...READER_WEBVIEW_PROPS}
          onShouldStartLoadWithRequest={allowReaderNavigation}
          onMessage={handleWebViewMessage}
          style={{ backgroundColor: palette.bg }}
        />
      </View>
    );
  }

  if (isLoading || !imageUri) {
    if (svgMarkup) {
      return (
        <View style={[styles.container, { backgroundColor: palette.bg }]}>
          <WebView
            source={{ html: withReaderCsp(`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=4.0,user-scalable=yes"></head><body style="margin:0;background:${palette.bg};min-height:100vh;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box">${svgMarkup}</body></html>`) }}
            {...READER_WEBVIEW_PROPS}
            onShouldStartLoadWithRequest={allowReaderNavigation}
            onMessage={onToggleControls}
            style={{ backgroundColor: palette.bg }}
          />
        </View>
      );
    }
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.link} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]} {...panResponder.panHandlers}>
      <GestureDetector gesture={pinchGesture}>
        <View style={[styles.imageViewport, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <Animated.Image
            source={{ uri: imageUri }}
            style={[styles.image, { width: windowWidth, height: windowHeight * 0.85 }, zoomStyle]}
            resizeMode="contain"
            onError={(e) => {
              const lowerName = (book.originalName || book.filePath || book.uri || '').toLowerCase();
              if ((book.format === 'avif' || /\.avif$/i.test(lowerName)) && !avifFallbackAttemptedRef.current) {
                logger.info(TAG, 'Native AVIF decoder unavailable on OS, trying Chromium WebView fallback');
                void tryAvifWebViewFallback();
                return;
              }
              logger.warn(TAG, 'Image rendering failed in viewer', e?.nativeEvent);
              setLoadError('Unable to display image preview.');
            }}
          />
        </View>
      </GestureDetector>
      {tiffPageCount > 1 && (
        <View style={[styles.tiffNavBar, { bottom: Math.max(insets.bottom + 16, 24), backgroundColor: palette.surface, borderColor: palette.muted + '44' }]}>
          <TouchableOpacity
            onPress={() => handleTiffPageChange(tiffPageIndex - 1)}
            disabled={tiffPageIndex === 0}
            style={[styles.tiffNavBtn, tiffPageIndex === 0 && styles.tiffNavDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Previous TIFF page"
            hitSlop={10}
          >
            <Text style={[styles.tiffNavText, { color: palette.text }]}>Prev</Text>
          </TouchableOpacity>
          <Text style={[styles.tiffNavLabel, { color: palette.muted }]}>
            Page {tiffPageIndex + 1} / {tiffPageCount}
          </Text>
          <TouchableOpacity
            onPress={() => handleTiffPageChange(tiffPageIndex + 1)}
            disabled={tiffPageIndex >= tiffPageCount - 1}
            style={[styles.tiffNavBtn, tiffPageIndex >= tiffPageCount - 1 && styles.tiffNavDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Next TIFF page"
            hitSlop={10}
          >
            <Text style={[styles.tiffNavText, { color: palette.text }]}>Next</Text>
          </TouchableOpacity>
        </View>
      )}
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
  imageViewport: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    alignSelf: 'center',
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
  },
  tiffNavBar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  tiffNavBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tiffNavDisabled: {
    opacity: 0.35,
  },
  tiffNavText: {
    fontSize: 14,
    fontWeight: '600',
  },
  tiffNavLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
});
