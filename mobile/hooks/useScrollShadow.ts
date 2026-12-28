import { useCallback, useEffect, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/**
 * Tracks whether a scrollable container is actively scrolling away from rest.
 * Scroll shadow indicators stay hidden on initial load and after scrolling settles.
 */
export function useScrollShadow(idleDelayMs = 500) {
  const [isScrolling, setIsScrolling] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearTimer();
    idleTimerRef.current = setTimeout(() => {
      if (!draggingRef.current) {
        setIsScrolling(false);
      }
    }, idleDelayMs);
  }, [clearTimer, idleDelayMs]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = event.nativeEvent?.contentOffset?.y ?? 0;
    if (offsetY <= 2) {
      clearTimer();
      setIsScrolling(false);
      return;
    }
    setIsScrolling(true);
    scheduleHide();
  }, [clearTimer, scheduleHide]);

  const onScrollBeginDrag = useCallback(() => {
    draggingRef.current = true;
    clearTimer();
  }, [clearTimer]);

  const onScrollEndDrag = useCallback(() => {
    draggingRef.current = false;
    scheduleHide();
  }, [scheduleHide]);

  const onMomentumScrollBegin = useCallback(() => {
    clearTimer();
    setIsScrolling(true);
  }, [clearTimer]);

  const onMomentumScrollEnd = useCallback(() => {
    draggingRef.current = false;
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => clearTimer, [clearTimer]);

  return {
    isScrolling,
    scrollProps: {
      onScroll,
      onScrollBeginDrag,
      onScrollEndDrag,
      onMomentumScrollBegin,
      onMomentumScrollEnd,
      scrollEventThrottle: 16 as const,
    },
  };
}
