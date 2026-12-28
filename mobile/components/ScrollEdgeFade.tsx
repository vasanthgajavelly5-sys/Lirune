import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useThemeContext } from '@/theme/ThemeContext';

interface ScrollEdgeFadeProps {
  edge?: 'top' | 'bottom';
  color: string;
  height?: number;
  visible?: boolean;
}

function hexToRgba(color: string, alpha: number): string {
  const hex = color.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(hex)) return 'transparent';
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Light mist shading and alpha fade at pinned scroll boundaries while actively
 * scrolling. Remains transparent at rest so headers sit cleanly when idle.
 */
export function ScrollEdgeFade({ edge = 'top', color, height = 18, visible = false }: ScrollEdgeFadeProps) {
  const { scheme } = useThemeContext();
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [opacity, visible]);

  const isTop = edge === 'top';
  const direction = isTop ? 'to bottom' : 'to top';
  const shadowColor = scheme === 'dark' ? 'rgba(0, 0, 0, 0.24)' : 'rgba(26, 22, 48, 0.06)';
  const fadeBg = `linear-gradient(${direction}, ${hexToRgba(color, 0.96)} 0%, ${hexToRgba(color, 0.56)} 48%, ${hexToRgba(color, 0)} 100%)`;
  const mistShadow = `linear-gradient(${direction}, ${shadowColor} 0%, rgba(0, 0, 0, 0) 100%)`;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.edge,
        isTop ? styles.top : styles.bottom,
        { height, backgroundImage: fadeBg, opacity },
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.shadowBand,
          isTop ? styles.top : styles.bottom,
          { height: Math.max(8, Math.round(height * 0.65)), backgroundImage: mistShadow },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  edge: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 3,
  },
  shadowBand: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  top: {
    top: 0,
  },
  bottom: {
    bottom: 0,
  },
});
