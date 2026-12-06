/**
 * Lirune Reader Mobile — AppThemeSwitch
 * Sliding transition switch matching the Windows desktop library view (.app-theme-switch).
 */

import React, { useEffect, useRef } from 'react';
import {
  TouchableOpacity,
  View,
  StyleSheet,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '@/theme/ThemeContext';

interface AppThemeSwitchProps {
  isDark: boolean;
  appTheme?: 'light' | 'system' | 'dark';
  onToggle: () => void;
  onSelectTheme?: (mode: 'light' | 'system' | 'dark') => void;
  colors: ThemeColors;
  compact?: boolean;
}

function getTargetOffset(mode: 'light' | 'system' | 'dark', compact?: boolean): number {
  if (compact) return mode === 'light' ? 0 : mode === 'system' ? 13 : 26;
  return mode === 'light' ? 0 : mode === 'system' ? 37 : 74;
}

export function AppThemeSwitch({
  isDark,
  appTheme,
  onToggle,
  onSelectTheme,
  colors,
  compact,
}: AppThemeSwitchProps) {
  const activeMode: 'light' | 'system' | 'dark' = appTheme ?? (isDark ? 'dark' : 'light');
  const thumbAnim = useRef(new Animated.Value(getTargetOffset(activeMode, compact))).current;

  useEffect(() => {
    Animated.spring(thumbAnim, {
      toValue: getTargetOffset(activeMode, compact),
      tension: 160,
      friction: 12,
      useNativeDriver: true,
    }).start();
  }, [activeMode, compact, thumbAnim]);

  const handleCycle = () => {
    if (onSelectTheme) {
      const next = activeMode === 'light' ? 'system' : activeMode === 'system' ? 'dark' : 'light';
      onSelectTheme(next);
    } else {
      onToggle();
    }
  };

  if (compact) {
    const compactIcon = activeMode === 'system' ? 'desktop-outline' : activeMode === 'dark' ? 'moon' : 'sunny';
    const compactColor = activeMode === 'light' ? colors.warning : colors.accent;
    return (
      <TouchableOpacity
        style={[
          styles.compactTrack,
          {
            backgroundColor: colors.surfaceElevated,
            borderColor: colors.borderSubtle,
          },
        ]}
        onPress={handleCycle}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Theme: ${activeMode}. Tap to switch between Light, System, and Dark.`}
      >
        <Animated.View
          style={[
            styles.compactThumb,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderSubtle,
              transform: [{ translateX: thumbAnim }],
            },
          ]}
        >
          <Ionicons
            name={compactIcon}
            size={12}
            color={compactColor}
          />
        </Animated.View>
      </TouchableOpacity>
    );
  }

  return (
    <View
      style={[
        styles.switchContainer,
        {
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.borderSubtle,
        },
      ]}
      accessibilityRole="radiogroup"
      accessibilityLabel="Switch light, system default, or dark mode"
    >
      <View style={styles.track}>
        {/* Animated Sliding Thumb */}
        <Animated.View
          style={[
            styles.thumb,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderSubtle,
              transform: [{ translateX: thumbAnim }],
            },
          ]}
        />

        {/* Sun Icon (Left) */}
        <TouchableOpacity
          style={[styles.iconSlot, styles.sunSlot, { opacity: activeMode === 'light' ? 1 : 0.45 }]}
          onPress={() => (onSelectTheme ? onSelectTheme('light') : handleCycle())}
          accessibilityRole="radio"
          accessibilityState={{ checked: activeMode === 'light' }}
          accessibilityLabel="Light mode"
          activeOpacity={0.8}
        >
          <Ionicons name="sunny" size={15} color={colors.warning} style={styles.iconGlyph} />
        </TouchableOpacity>

        {/* System PC Icon (Center) */}
        <TouchableOpacity
          style={[styles.iconSlot, styles.systemSlot, { opacity: activeMode === 'system' ? 1 : 0.45 }]}
          onPress={() => (onSelectTheme ? onSelectTheme('system') : handleCycle())}
          accessibilityRole="radio"
          accessibilityState={{ checked: activeMode === 'system' }}
          accessibilityLabel="System default theme"
          activeOpacity={0.8}
        >
          <Ionicons name="desktop-outline" size={14} color={colors.text} style={styles.iconGlyph} />
        </TouchableOpacity>

        {/* Moon Icon (Right) */}
        <TouchableOpacity
          style={[styles.iconSlot, styles.moonSlot, { opacity: activeMode === 'dark' ? 1 : 0.45 }]}
          onPress={() => (onSelectTheme ? onSelectTheme('dark') : handleCycle())}
          accessibilityRole="radio"
          accessibilityState={{ checked: activeMode === 'dark' }}
          accessibilityLabel="Dark mode"
          activeOpacity={0.8}
        >
          <Ionicons name="moon" size={14} color={colors.accent} style={styles.iconGlyph} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  switchContainer: {
    width: 112,
    height: 38,
    borderRadius: 20,
    padding: 3,
    borderWidth: 1,
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.12,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  track: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  thumb: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    zIndex: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.18,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  iconSlot: {
    position: 'absolute',
    top: 0,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  sunSlot: {
    left: 0,
  },
  systemSlot: {
    left: 37,
  },
  moonSlot: {
    left: 74,
  },
  iconGlyph: {
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  compactTrack: {
    width: 54,
    height: 28,
    borderRadius: 14,
    padding: 2,
    borderWidth: 1,
    justifyContent: 'center',
  },
  compactThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

