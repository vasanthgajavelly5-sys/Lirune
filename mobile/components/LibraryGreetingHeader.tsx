import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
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
      <Text style={[styles.kicker, { color: colors.accent }]}>{periodLabel} · Lirune Library</Text>
      <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{title}</Text>
      <Text style={[styles.supporting, { color: colors.textSecondary }]} numberOfLines={2}>{supporting}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0, justifyContent: 'center' },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase' },
  title: { marginTop: 3, fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.35 },
  supporting: { marginTop: 3, fontSize: 12, lineHeight: 17 },
});
