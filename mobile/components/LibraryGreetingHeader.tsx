import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { Typography } from '@/theme';
import { useThemeContext } from '@/theme/ThemeContext';

export function LibraryGreetingHeader({
  title,
}: { title: string }) {
  const { colors } = useThemeContext();
  return (
    <View style={styles.container}>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.text }]}
        numberOfLines={2}
      >
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { minWidth: 0, justifyContent: 'center' },
  title: { ...Typography.titleMedium, fontWeight: '800', letterSpacing: -0.35 },
});
