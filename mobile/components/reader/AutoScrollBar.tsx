/**
 * Lirune Reader Mobile — Floating Auto-Scroll Control Panel
 */

import React, { useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { READER_THEMES, isDarkReaderTheme } from '@/theme/Colors';
import { useThemeContext } from '@/theme/ThemeContext';
import {
  type AutoScrollStatus,
  MIN_AUTO_SCROLL_SPEED,
  MAX_AUTO_SCROLL_SPEED,
  AUTO_SCROLL_SPEED_STEP,
  clampAutoScrollSpeed,
  stepAutoScrollSpeed,
} from '@/services/reader/autoScroll';

interface AutoScrollBarProps {
  visible: boolean;
  status: AutoScrollStatus;
  speed: number;
  reducedMotion: boolean;
  pauseReason?: string;
  themeName: string;
  controlsVisible: boolean;
  largeTouchTargets?: boolean;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onChangeSpeed: (speed: number) => void;
  onDismiss: () => void;
}

export function AutoScrollBar({
  visible,
  status,
  speed,
  reducedMotion,
  pauseReason,
  themeName,
  controlsVisible,
  largeTouchTargets = false,
  onTogglePlayPause,
  onStop,
  onChangeSpeed,
  onDismiss,
}: AutoScrollBarProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { colors } = useThemeContext();
  const palette = READER_THEMES[themeName] || READER_THEMES.neutral;
  const isDark = isDarkReaderTheme(themeName);
  const trackWidthRef = useRef(1);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const accentColor = palette.link || colors.accent;
  const accentFg = isDark ? colors.background : palette.bg;
  const borderCol = palette.border || colors.border;
  const trackBg = isDark ? colors.border : colors.background;
  const btnSize = largeTouchTargets ? 48 : 44;

  const updateFromRatio = (locationX: number) => {
    const ratio = Math.max(0, Math.min(1, locationX / Math.max(1, trackWidthRef.current)));
    const next = clampAutoScrollSpeed(
      MIN_AUTO_SCROLL_SPEED + ratio * (MAX_AUTO_SCROLL_SPEED - MIN_AUTO_SCROLL_SPEED)
    );
    onChangeSpeed(next);
  };

  const trackPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => updateFromRatio(e.nativeEvent.locationX),
        onPanResponderMove: (e) => updateFromRatio(e.nativeEvent.locationX),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onChangeSpeed]
  );

  if (!visible) return null;

  const ratio = (clampAutoScrollSpeed(speed) - MIN_AUTO_SCROLL_SPEED) / (MAX_AUTO_SCROLL_SPEED - MIN_AUTO_SCROLL_SPEED);
  const isRunning = status === 'running';
  const statusText = isRunning
    ? (reducedMotion ? 'Step mode' : 'Scrolling')
    : status === 'paused'
      ? (pauseReason || 'Paused')
      : 'Ready';

  const bottomOffset = (controlsVisible ? 68 : 14) + insets.bottom;
  const isNarrow = windowWidth < 380;

  return (
    <View
      style={[
        styles.wrapper,
        {
          bottom: bottomOffset,
          paddingHorizontal: Math.max(12, insets.left, insets.right),
        },
      ]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: palette.surface,
            borderColor: borderCol,
            maxWidth: Math.min(460, windowWidth - 24),
          },
        ]}
        accessible={false}
      >
        <View style={styles.topRow}>
          <View style={styles.statusGroup} accessibilityLiveRegion="polite">
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isRunning ? accentColor : palette.muted },
              ]}
            />
            <Text style={[styles.statusText, { color: palette.muted }]} numberOfLines={1}>
              {statusText}
            </Text>
          </View>

          <View style={styles.actionGroup}>
            <TouchableOpacity
              onPress={onTogglePlayPause}
              style={[
                styles.playBtn,
                {
                  width: btnSize,
                  height: btnSize,
                  borderRadius: btnSize / 2,
                  backgroundColor: accentColor,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={isRunning ? 'Pause Auto-Scroll' : 'Start or resume Auto-Scroll'}
              accessibilityState={{ selected: isRunning }}
            >
              <Ionicons name={isRunning ? 'pause' : 'play'} size={20} color={accentFg} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onStop}
              style={[styles.iconBtn, { width: btnSize, height: btnSize }]}
              accessibilityRole="button"
              accessibilityLabel="Stop Auto-Scroll"
            >
              <Ionicons name="stop" size={18} color={palette.text} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onDismiss}
              style={[styles.iconBtn, { width: btnSize, height: btnSize }]}
              accessibilityRole="button"
              accessibilityLabel="Dismiss Auto-Scroll panel"
              accessibilityHint="Hides the panel without stopping Auto-Scroll"
            >
              <Ionicons name="close" size={20} color={palette.muted} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.speedRow, isNarrow && styles.speedRowCompact]}>
          <TouchableOpacity
            onPress={() => onChangeSpeed(stepAutoScrollSpeed(speed, -AUTO_SCROLL_SPEED_STEP))}
            disabled={speed <= MIN_AUTO_SCROLL_SPEED}
            style={[
              styles.iconBtn,
              { width: btnSize, height: btnSize, opacity: speed <= MIN_AUTO_SCROLL_SPEED ? 0.35 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Decrease auto-scroll speed"
          >
            <Ionicons name="remove" size={18} color={palette.text} />
          </TouchableOpacity>

          <View
            style={styles.sliderWrap}
            onLayout={(e) => {
              trackWidthRef.current = Math.max(1, e.nativeEvent.layout.width);
            }}
            accessible={true}
            accessibilityRole="adjustable"
            accessibilityLabel="Auto-Scroll speed"
            accessibilityValue={{
              min: MIN_AUTO_SCROLL_SPEED,
              max: MAX_AUTO_SCROLL_SPEED,
              now: speed,
              text: `${speed} pixels per second`,
            }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'increment') {
                onChangeSpeed(stepAutoScrollSpeed(speedRef.current, AUTO_SCROLL_SPEED_STEP));
              } else if (e.nativeEvent.actionName === 'decrement') {
                onChangeSpeed(stepAutoScrollSpeed(speedRef.current, -AUTO_SCROLL_SPEED_STEP));
              }
            }}
            {...trackPanResponder.panHandlers}
          >
            <View style={[styles.track, { backgroundColor: trackBg }]}>
              <View style={[styles.trackFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: accentColor }]} />
              <View
                style={[
                  styles.thumb,
                  {
                    left: `${Math.round(ratio * 100)}%`,
                    backgroundColor: accentColor,
                    borderColor: palette.surface,
                  },
                ]}
              />
            </View>
          </View>

          <TouchableOpacity
            onPress={() => onChangeSpeed(stepAutoScrollSpeed(speed, AUTO_SCROLL_SPEED_STEP))}
            disabled={speed >= MAX_AUTO_SCROLL_SPEED}
            style={[
              styles.iconBtn,
              { width: btnSize, height: btnSize, opacity: speed >= MAX_AUTO_SCROLL_SPEED ? 0.35 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Increase auto-scroll speed"
          >
            <Ionicons name="add" size={18} color={palette.text} />
          </TouchableOpacity>

          <Text style={[styles.speedLabel, { color: palette.text }]} accessibilityLiveRegion="polite">
            {speed} px/s
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 95,
  },
  card: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    elevation: 8,
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  playBtn: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 22,
  },
  speedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  speedRowCompact: {
    gap: 2,
  },
  sliderWrap: {
    flex: 1,
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  track: {
    height: 5,
    borderRadius: 3,
    position: 'relative',
    justifyContent: 'center',
  },
  trackFill: {
    height: '100%',
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    marginLeft: -9,
    borderWidth: 2,
  },
  speedLabel: {
    minWidth: 56,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
