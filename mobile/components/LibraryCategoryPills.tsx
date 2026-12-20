/**
 * Lirune Reader Mobile — Library Category Pill Switch
 * Cohesive segmented capsule for All, Reading, and Favorites using Reanimated UI-thread glide.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { FilterType } from '@/models/Book';
import { useThemeContext } from '@/theme/ThemeContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface CategoryPillOption {
  id: FilterType;
  label: string;
  count: number;
}

interface LibraryCategoryPillsProps {
  options: CategoryPillOption[];
  selectedId: FilterType;
  onSelect: (id: FilterType) => void;
}

const GLIDE_EASING = Easing.bezier(0.22, 1, 0.36, 1);
const PILL_GAP = 6;

export function LibraryCategoryPills({
  options,
  selectedId,
  onSelect,
}: LibraryCategoryPillsProps) {
  const { colors, scheme } = useThemeContext();
  const isDark = scheme === 'dark';
  const reducedMotion = useReducedMotion();

  const [optimisticId, setOptimisticId] = useState<FilterType>(selectedId);
  const [trackWidth, setTrackWidth] = useState(0);
  const selectedIdRef = useRef<FilterType>(selectedId);
  const pendingRevertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  selectedIdRef.current = selectedId;

  useEffect(() => {
    if (pendingRevertTimerRef.current) {
      clearTimeout(pendingRevertTimerRef.current);
      pendingRevertTimerRef.current = null;
    }
    setOptimisticId(selectedId);
  }, [selectedId]);

  const activeId = optimisticId;
  const selectedIndex = Math.max(0, options.findIndex((opt) => opt.id === activeId));
  const totalGapsWidth = PILL_GAP * Math.max(0, options.length - 1);
  const slotWidth = trackWidth > 0 && options.length > 0 ? Math.max(0, (trackWidth - totalGapsWidth) / options.length) : 0;

  const translateX = useSharedValue(0);
  const glideScaleX = useSharedValue(1);
  const hasPositionedRef = useRef(false);
  const pendingSelectFrameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pendingSelectFrameRef.current !== null) {
        cancelAnimationFrame(pendingSelectFrameRef.current);
      }
      if (pendingRevertTimerRef.current) {
        clearTimeout(pendingRevertTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = selectedIndex * (slotWidth + PILL_GAP);

    if (!hasPositionedRef.current || reducedMotion) {
      hasPositionedRef.current = true;
      translateX.value = targetX;
      glideScaleX.value = 1;
      return;
    }

    translateX.value = withTiming(targetX, { duration: 260, easing: GLIDE_EASING });
    glideScaleX.value = withSequence(
      withTiming(1.05, { duration: 110, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 150, easing: GLIDE_EASING })
    );
  }, [selectedIndex, slotWidth, reducedMotion, translateX, glideScaleX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { scaleX: glideScaleX.value },
    ],
  }));

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    if (Math.abs(nextWidth - trackWidth) > 0.5) {
      setTrackWidth(nextWidth);
    }
  };

  const handlePress = (chipId: FilterType) => {
    if (chipId === activeId) return;
    setOptimisticId(chipId);
    if (pendingRevertTimerRef.current) {
      clearTimeout(pendingRevertTimerRef.current);
    }
    pendingRevertTimerRef.current = setTimeout(() => {
      pendingRevertTimerRef.current = null;
      setOptimisticId(selectedIdRef.current);
    }, 180);
    if (pendingSelectFrameRef.current !== null) {
      cancelAnimationFrame(pendingSelectFrameRef.current);
    }
    pendingSelectFrameRef.current = requestAnimationFrame(() => {
      pendingSelectFrameRef.current = null;
      onSelect(chipId);
    });
  };

  return (
    <View style={styles.trackWrapper}>
      <View
        style={[
          styles.trackShell,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderSubtle,
          },
        ]}
      >
        <View style={styles.trackRow} onLayout={handleTrackLayout} accessibilityRole="tablist">
          {slotWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePillBg,
                {
                  width: slotWidth,
                  backgroundColor: colors.accent,
                },
                indicatorStyle,
              ]}
            />
          )}

          {options.map((chip) => {
            const isSelected = chip.id === activeId;
            return (
              <TouchableOpacity
                key={chip.id}
                style={styles.pillButton}
                hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}
                onPress={() => handlePress(chip.id)}
                activeOpacity={0.82}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${chip.label}, ${chip.count} ${chip.count === 1 ? 'book' : 'books'}`}
              >
                {chip.id === 'favorites' && (
                  <Ionicons
                    name={isSelected ? 'heart' : 'heart-outline'}
                    size={12}
                    color={isSelected ? colors.accentForeground : colors.favorite}
                    style={styles.pillIcon}
                  />
                )}
                {chip.id === 'reading' && (
                  <Ionicons
                    name={isSelected ? 'book' : 'book-outline'}
                    size={12}
                    color={isSelected ? colors.accentForeground : colors.textSecondary}
                    style={styles.pillIcon}
                  />
                )}
                {chip.id === 'finished' && (
                  <Ionicons
                    name={isSelected ? 'checkmark-done' : 'checkmark-done-outline'}
                    size={12}
                    color={isSelected ? colors.accentForeground : colors.textSecondary}
                    style={styles.pillIcon}
                  />
                )}
                <Text
                  style={[
                    styles.pillLabel,
                    { color: isSelected ? colors.accentForeground : colors.textSecondary },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                >
                  {chip.label}
                </Text>
                <View
                  style={[
                    styles.countBadge,
                    {
                      backgroundColor: isSelected
                        ? isDark ? 'rgba(0, 0, 0, 0.24)' : 'rgba(255, 255, 255, 0.24)'
                        : isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.countText,
                      { color: isSelected ? colors.accentForeground : colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {chip.count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  trackWrapper: {
    flex: 1,
    minWidth: 0,
    maxWidth: 490,
  },
  trackShell: {
    width: '100%',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  trackRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: PILL_GAP,
    height: 32,
  },
  activePillBg: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
  },
  pillButton: {
    flex: 1,
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  pillIcon: {
    marginRight: 5,
  },
  pillLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
    flexShrink: 1,
  },
  countBadge: {
    marginLeft: 5,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
