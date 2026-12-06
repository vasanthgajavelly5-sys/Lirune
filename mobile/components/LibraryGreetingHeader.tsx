import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { Typography } from '@/theme';
import { useThemeContext } from '@/theme/ThemeContext';

export function LibraryGreetingHeader({
  title,
  align = 'left',
}: { title: string; align?: 'left' | 'center' | 'right' }) {
  const { colors } = useThemeContext();
  return (
    <View
      style={[
        styles.container,
        align === 'center' && styles.containerCenter,
        align === 'right' && styles.containerRight,
      ]}
    >
      <Text
        accessibilityRole="header"
        style={[
          styles.title,
          { color: colors.text },
          align === 'center' && styles.titleCenter,
          align === 'right' && styles.titleRight,
        ]}
        numberOfLines={2}
      >
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { minWidth: 0, justifyContent: 'center' },
  containerCenter: { alignItems: 'center', flexShrink: 1 },
  containerRight: { alignItems: 'flex-end', flexShrink: 1 },
  title: { ...Typography.titleMedium, fontWeight: '800', letterSpacing: -0.35 },
  titleCenter: { textAlign: 'center' },
  titleRight: { textAlign: 'right' },
});
