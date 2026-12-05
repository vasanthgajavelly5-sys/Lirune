import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { Typography } from '@/theme';
import { useThemeContext } from '@/theme/ThemeContext';

export function LibraryGreetingHeader({
  title,
  supporting,
  periodLabel,
}: {
  title: string;
  supporting: string;
  periodLabel: string;
}) {
  const { colors } = useThemeContext();
  return (
    <View style={styles.container}>
      <Text style={[styles.kicker, { color: colors.textSecondary }]}>{periodLabel} · Lirune Library</Text>
      <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{title}</Text>
      <Text style={[styles.supporting, { color: colors.textSecondary }]} numberOfLines={2}>{supporting}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { minWidth: 0, justifyContent: 'center' },
  kicker: { ...Typography.labelSmall, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase' },
  title: { ...Typography.titleMedium, marginTop: 3, fontWeight: '800', letterSpacing: -0.35 },
  supporting: { ...Typography.bodySmall, marginTop: 3 },
});
