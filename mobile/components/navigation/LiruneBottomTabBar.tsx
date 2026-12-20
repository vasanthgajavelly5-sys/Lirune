/**
 * Lirune Reader Mobile — Floating Pill-Glide Bottom Navigation
 * Displays 4 evenly distributed tabs inside a floating rounded capsule on phones;
 * uses UI-thread Reanimated capsule glide so transitions remain fluid during tab mounts.
 * Hides on tablets where the persistent LiruneSideRail is active.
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useThemeContext } from '@/theme/ThemeContext';
import { isNavRouteActive, useLiruneNavigation } from '@/components/navigation/NavigationContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTranslation } from '@/i18n/useTranslation';

export interface BottomTabItem {
  id: string;
  label: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

// Phone bottom bar: 4 core tabs only — Files, Annotations, Vocabulary & Statistics
// live in the slide-out drawer menu on phones and the persistent side rail on tablets.
export const BOTTOM_TAB_ITEMS: BottomTabItem[] = [
  {
    id: 'library',
    label: 'Library',
    route: '/',
    icon: 'book-outline',
    activeIcon: 'book',
  },
  {
    id: 'folders',
    label: 'Folders',
    route: '/folders',
    icon: 'folder-outline',
    activeIcon: 'folder',
  },
  {
    id: 'collections',
    label: 'Collections',
    route: '/collections',
    icon: 'albums-outline',
    activeIcon: 'albums',
  },
  {
    id: 'settings',
    label: 'Settings',
    route: '/settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
];

const GLIDE_EASING = Easing.bezier(0.22, 1, 0.36, 1);

export function LiruneBottomTabBar() {
  const { isWideScreen } = useLiruneNavigation();
  const { colors, scheme } = useThemeContext();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();

  const routeActiveIndex = BOTTOM_TAB_ITEMS.findIndex((item) => isNavRouteActive(item.route, pathname));
  const [optimisticIndex, setOptimisticIndex] = useState(routeActiveIndex);
  const [trackWidth, setTrackWidth] = useState(0);
  const slotWidth = trackWidth > 0 ? trackWidth / BOTTOM_TAB_ITEMS.length : 0;

  const translateX = useSharedValue(0);
  const glideScaleX = useSharedValue(1);
  const indicatorOpacity = useSharedValue(routeActiveIndex >= 0 ? 1 : 0);
  const hasPositionedRef = useRef(false);
  const pendingNavFrameRef = useRef<number | null>(null);

  useEffect(() => {
    setOptimisticIndex(routeActiveIndex);
  }, [routeActiveIndex]);

  useEffect(() => {
    return () => {
      if (pendingNavFrameRef.current !== null) {
        cancelAnimationFrame(pendingNavFrameRef.current);
      }
    };
  }, []);

  const activeIndex = optimisticIndex;

  useEffect(() => {
    if (slotWidth <= 0) return;
    if (activeIndex < 0) {
      indicatorOpacity.value = reducedMotion ? 0 : withTiming(0, { duration: 120 });
      return;
    }

    const targetX = activeIndex * slotWidth;
    if (!hasPositionedRef.current || reducedMotion) {
      hasPositionedRef.current = true;
      translateX.value = targetX;
      glideScaleX.value = 1;
      indicatorOpacity.value = 1;
      return;
    }

    indicatorOpacity.value = withTiming(1, { duration: 140 });
    translateX.value = withTiming(targetX, { duration: 280, easing: GLIDE_EASING });
    glideScaleX.value = withSequence(
      withTiming(1.06, { duration: 120, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 160, easing: GLIDE_EASING })
    );
  }, [activeIndex, slotWidth, reducedMotion, translateX, glideScaleX, indicatorOpacity]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.value,
    transform: [
      { translateX: translateX.value },
      { scaleX: glideScaleX.value },
    ],
  }));

  // On wide screens (tablets), the persistent side rail handles navigation.
  if (isWideScreen) {
    return null;
  }

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    if (Math.abs(nextWidth - trackWidth) > 0.5) {
      setTrackWidth(nextWidth);
    }
  };

  const handleNavigate = (route: string, index: number) => {
    if (index === activeIndex) return;
    setOptimisticIndex(index);
    if (slotWidth > 0) {
      const targetX = index * slotWidth;
      if (reducedMotion) {
        translateX.value = targetX;
        glideScaleX.value = 1;
      } else {
        translateX.value = withTiming(targetX, { duration: 280, easing: GLIDE_EASING });
        glideScaleX.value = withSequence(
          withTiming(1.06, { duration: 120, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 160, easing: GLIDE_EASING })
        );
      }
      indicatorOpacity.value = 1;
    }

    if (pendingNavFrameRef.current !== null) {
      cancelAnimationFrame(pendingNavFrameRef.current);
    }
    pendingNavFrameRef.current = requestAnimationFrame(() => {
      pendingNavFrameRef.current = null;
      if (route === '/') {
        router.replace('/(tabs)');
      } else {
        router.replace(`/(tabs)${route}` as any);
      }
    });
  };

  const isDark = scheme === 'dark';
  const bottomPadding = Math.max(insets.bottom, 10) + 4;

  return (
    <View
      style={[
        styles.dockContainer,
        {
          backgroundColor: colors.background,
          paddingBottom: bottomPadding,
        },
      ]}
    >
      <View
        style={[
          styles.capsule,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderSubtle,
            shadowOpacity: isDark ? 0.34 : 0.08,
          },
        ]}
      >
        <View style={styles.tabRow} onLayout={handleTrackLayout} accessibilityRole="tablist">
          {slotWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.glideIndicator,
                {
                  width: slotWidth,
                  backgroundColor: isDark ? 'rgba(238, 236, 248, 0.14)' : colors.accentSoft,
                  borderColor: colors.border,
                },
                indicatorStyle,
              ]}
            >
              <View style={[styles.glideBottomAccent, { backgroundColor: colors.accent }]} />
            </Animated.View>
          )}

          {BOTTOM_TAB_ITEMS.map((item, index) => {
            const isActive = index === activeIndex;
            const iconColor = isActive ? colors.accent : colors.textMuted;
            const labelColor = isActive ? colors.text : colors.textSecondary;

            return (
              <TouchableOpacity
                key={item.id}
                style={styles.tabButton}
                onPress={() => handleNavigate(item.route, index)}
                activeOpacity={0.78}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`${t(`nav.${item.id}`)} tab`}
              >
                <Ionicons
                  name={isActive ? item.activeIcon : item.icon}
                  size={20}
                  color={iconColor}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    {
                      color: labelColor,
                      fontWeight: isActive ? '700' : '500',
                    },
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.25}
                >
                  {t(`nav.${item.id}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dockContainer: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  capsule: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
  },
  tabRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
  },
  glideIndicator: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  glideBottomAccent: {
    width: 24,
    height: 2.5,
    borderRadius: 2,
    marginBottom: 2,
    opacity: 0.9,
  },
  tabButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingBottom: 3,
    gap: 2,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.15,
  },
});
