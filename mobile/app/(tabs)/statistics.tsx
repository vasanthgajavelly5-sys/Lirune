import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import type { Book } from '@/models/Book';
import { useLibraryStore } from '@/state/libraryStore';
import { getBookRepository } from '@/repositories';
import { useThemeContext } from '@/theme/ThemeContext';

type DailyTotals = Record<string, number>;
type DailyProgress = Record<string, { pages: number; words: number }>;

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatDuration(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export default function StatisticsScreen() {
  const { colors } = useThemeContext();
  const { books } = useLibraryStore();
  const [dailyTotals, setDailyTotals] = useState<DailyTotals>({});
  const [dailyProgress, setDailyProgress] = useState<DailyProgress>({});
  const [totalTime, setTotalTime] = useState(0);

  const loadStats = useCallback(async () => {
    const repo = getBookRepository();
    const [daily, activity, progress] = await Promise.all([
      repo.getPreference<DailyTotals>('readingDailyTotals', {}),
      repo.getPreference<DailyProgress>('readingDailyProgress', {}),
      Promise.all(books.map((book) => repo.getReadingProgress(book.id))),
    ]);
    setDailyTotals(daily || {});
    setDailyProgress(activity || {});
    setTotalTime(progress.reduce((sum, item) => sum + (item?.timeSpent || 0), 0));
  }, [books]);
  useFocusEffect(useCallback(() => { void loadStats(); }, [loadStats]));

  const recentDays = useMemo(() => Array.from({ length: 7 }, (_, offset) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - offset));
    const key = localDayKey(date);
    return { key, label: date.toLocaleDateString(undefined, { weekday: 'short' }), ms: dailyTotals[key] || 0 };
  }), [dailyTotals]);

  const streak = useMemo(() => {
    let count = 0;
    const date = new Date();
    if (!(dailyTotals[localDayKey(date)] > 0)) date.setDate(date.getDate() - 1);
    while (dailyTotals[localDayKey(date)] > 0 && count < 366) {
      count++;
      date.setDate(date.getDate() - 1);
    }
    return count;
  }, [dailyTotals]);
  const maxDay = Math.max(1, ...recentDays.map((day) => day.ms));
  const todayKey = localDayKey(new Date());
  const todayTime = dailyTotals[todayKey] || 0;
  const todayPages = dailyProgress[todayKey]?.pages || 0;
  const todayWords = dailyProgress[todayKey]?.words || 0;
  const weeklyPages = recentDays.reduce((sum, day) => sum + (dailyProgress[day.key]?.pages || 0), 0);
  const currentYear = new Date().getFullYear();
  const isFinished = (book: Book) => Boolean(book.finishedAt) || book.progress >= 100;
  const finishTs = (book: Book) => book.finishedAt || book.lastReadDate;
  const finishedBooks = books.filter(isFinished).length;
  const finishedThisYear = books.filter(
    (book) => {
      if (!isFinished(book)) return false;
      const ts = finishTs(book);
      return Boolean(ts && new Date(ts).getFullYear() === currentYear);
    }
  ).length;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
        <LiruneNavButton />
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.text }]}>Reading Statistics</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Your reading activity stays on this device</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.metricGrid}>
          {[
            ['Reading time', formatDuration(totalTime)],
            ['Today', formatDuration(todayTime)],
            ['Day streak', `${streak} ${streak === 1 ? 'day' : 'days'}`],
            ['Finished (year / all)', `${finishedThisYear} / ${finishedBooks}`],
            ['Pages today / 7d', `${todayPages} / ${weeklyPages}`],
            ['Words today', todayWords.toLocaleString()],
          ].map(([label, value]) => (
            <View key={label} style={[styles.metric, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.chartCard, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.chartTitle, { color: colors.text }]}>Last 7 days</Text>
          <View style={styles.chart}>
            {recentDays.map((day) => (
              <View key={day.key} style={styles.barColumn}>
                <Text style={[styles.barValue, { color: colors.textMuted }]}>{day.ms ? formatDuration(day.ms) : ''}</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.bar, { height: `${Math.max(day.ms ? 6 : 0, (day.ms / maxDay) * 100)}%`, backgroundColor: colors.accent }]} />
                </View>
                <Text style={[styles.barLabel, { color: colors.textSecondary }]}>{day.label}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 66, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerText: { flex: 1 },
  title: { fontSize: 19, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 2 },
  content: { padding: 16, gap: 14 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: { width: '45%', minHeight: 100, padding: 14, borderWidth: 1, borderRadius: 15, justifyContent: 'center' },
  metricValue: { fontSize: 22, fontWeight: '700' },
  metricLabel: { marginTop: 5, fontSize: 12 },
  chartCard: { padding: 16, borderWidth: 1, borderRadius: 16 },
  chartTitle: { fontSize: 15, fontWeight: '700' },
  chart: { height: 190, marginTop: 18, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between', gap: 8 },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  barValue: { height: 14, fontSize: 9 },
  barTrack: { flex: 1, width: '65%', justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 7, backgroundColor: 'rgba(128,128,128,0.12)' },
  bar: { width: '100%', borderRadius: 7 },
  barLabel: { fontSize: 10 },
});
