/**
 * Lirune Reader Mobile — Non-interactive Warm / Blue-Light Overlay
 * Renders a soft amber filter over reader content without stealing touches or interfering
 * with gestures. Re-evaluates scheduled midnight-wrap windows cleanly on tick & foreground.
 */

import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import type { ReaderSettings } from '@/models/Book';
import { computeWarmOverlayAlpha } from '@/services/reader/warmFilter';

interface WarmFilterOverlayProps {
  settings: Partial<ReaderSettings>;
}

export function WarmFilterOverlay({ settings }: WarmFilterOverlayProps) {
  const [tickNow, setTickNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!settings.warmFilterScheduleEnabled || settings.warmFilterEnabled) return;
    setTickNow(Date.now());
    const interval = setInterval(() => {
      setTickNow(Date.now());
    }, 30000);
    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTickNow(Date.now());
    });
    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [settings.warmFilterScheduleEnabled, settings.warmFilterEnabled]);

  const alpha = computeWarmOverlayAlpha(settings, new Date(tickNow));
  if (alpha <= 0) return null;

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden={true}
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        { opacity: alpha },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: 'rgb(255, 168, 76)',
    zIndex: 9,
  },
});
