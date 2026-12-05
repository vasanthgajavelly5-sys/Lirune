/**
 * Lirune Reader Mobile — Reusable Auto-Scroll Hooks for WebView and ScrollView Readers
 */

import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';
import {
  type AutoScrollCommand,
  type AutoScrollWebViewEvent,
  buildWebViewAutoScrollScript,
  clampAutoScrollSpeed,
  computeElapsedScrollStep,
  computeReducedMotionStepIntervalMs,
} from '@/services/reader/autoScroll';

export function useWebViewAutoScroll(
  webViewRef: RefObject<WebView | null>,
  autoScroll: AutoScrollCommand | null | undefined,
  onAutoScrollEvent?: (event: AutoScrollWebViewEvent) => void,
  innerOnMessage?: (event: WebViewMessageEvent) => void
) {
  const commandRef = useRef(autoScroll);
  commandRef.current = autoScroll;

  const pushCommand = useCallback(() => {
    const cmd = commandRef.current;
    if (!cmd) return;
    webViewRef.current?.injectJavaScript(buildWebViewAutoScrollScript(cmd));
  }, [webViewRef]);

  useEffect(() => {
    if (!autoScroll) return;
    pushCommand();
  }, [autoScroll, pushCommand]);

  useEffect(() => {
    const view = webViewRef.current;
    return () => {
      view?.injectJavaScript(
        buildWebViewAutoScrollScript({ status: 'inactive', speed: 55, reducedMotion: false, revision: 0 })
      );
    };
  }, [webViewRef]);

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const data = JSON.parse(event?.nativeEvent?.data || '');
        if (data && (data.type === 'autoScrollState' || data.type === 'autoScrollReady')) {
          onAutoScrollEvent?.(data as AutoScrollWebViewEvent);
          return;
        }
      } catch {
        // Non-JSON or selection message falls through to the reader component handler.
      }
      innerOnMessage?.(event);
    },
    [onAutoScrollEvent, innerOnMessage]
  );

  return { onMessage, syncAutoScrollOnLoad: pushCommand };
}

export interface ScrollViewMetrics {
  scrollY: number;
  contentHeight: number;
  viewportHeight: number;
}

export interface ScrollableHandle {
  scrollTo: (options: { x?: number; y?: number; animated?: boolean }) => void;
}

export function useScrollViewAutoScroll(
  scrollViewRef: RefObject<ScrollableHandle | null>,
  autoScroll: AutoScrollCommand | null | undefined,
  metricsRef: RefObject<ScrollViewMetrics>,
  onAutoScrollEvent?: (event: AutoScrollWebViewEvent) => void,
  onReachChunkEnd?: () => boolean
) {
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const carryRef = useRef(0);
  const lastTsRef = useRef<number | null>(null);
  const speedRef = useRef(55);
  speedRef.current = clampAutoScrollSpeed(autoScroll?.speed ?? 55);
  const scrollStatus = autoScroll?.status ?? 'inactive';
  const scrollReducedMotion = Boolean(autoScroll?.reducedMotion);
  const scrollRevision = autoScroll?.revision ?? 0;

  const cancelLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lastTsRef.current = null;
  }, []);

  useEffect(() => {
    cancelLoop();
    if (scrollStatus !== 'running') {
      if (scrollStatus === 'inactive') carryRef.current = 0;
      return;
    }

    let cancelled = false;
    const finishOrAdvance = () => {
      if (onReachChunkEnd?.()) {
        carryRef.current = 0;
        return false;
      }
      cancelLoop();
      carryRef.current = 0;
      onAutoScrollEvent?.({ type: 'autoScrollState', status: 'ended', reason: 'Reached end of document.' });
      return true;
    };

    if (scrollReducedMotion) {
      const stepOnce = () => {
        if (cancelled) return;
        const m = metricsRef.current;
        if (m.viewportHeight <= 0 || m.contentHeight <= 0) return;
        const maxY = Math.max(0, m.contentHeight - m.viewportHeight);
        const stepPx = Math.max(64, Math.round((m.viewportHeight || 600) * 0.28));
        if (maxY <= 1 || m.scrollY >= maxY - 1) {
          if (finishOrAdvance()) return;
        } else {
          const nextY = Math.min(maxY, m.scrollY + stepPx);
          m.scrollY = nextY;
          scrollViewRef.current?.scrollTo({ y: nextY, animated: false });
          if (nextY >= maxY - 1 && finishOrAdvance()) return;
        }
        timerRef.current = setTimeout(
          stepOnce,
          computeReducedMotionStepIntervalMs(speedRef.current, stepPx)
        );
      };
      timerRef.current = setTimeout(
        stepOnce,
        computeReducedMotionStepIntervalMs(speedRef.current, Math.max(64, Math.round((metricsRef.current.viewportHeight || 600) * 0.28)))
      );
      return () => {
        cancelled = true;
        cancelLoop();
      };
    }

    lastTsRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = (now: number) => {
      if (cancelled) return;
      const m = metricsRef.current;
      if (m.viewportHeight <= 0 || m.contentHeight <= 0) return;
      const maxY = Math.max(0, m.contentHeight - m.viewportHeight);
      if (maxY <= 1 || m.scrollY >= maxY - 1) {
        if (finishOrAdvance()) return;
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      const prev = lastTsRef.current ?? now;
      lastTsRef.current = now;
      const step = computeElapsedScrollStep(carryRef.current, speedRef.current, now - prev);
      carryRef.current = step.carryPx;
      if (step.deltaPx >= 1) {
        const nextY = Math.min(maxY, m.scrollY + step.deltaPx);
        m.scrollY = nextY;
        scrollViewRef.current?.scrollTo({ y: nextY, animated: false });
        if (nextY >= maxY - 1 && finishOrAdvance()) return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelLoop();
    };
  }, [scrollStatus, scrollReducedMotion, scrollRevision, cancelLoop, metricsRef, onAutoScrollEvent, onReachChunkEnd, scrollViewRef]);

  return { cancelLoop };
}
