import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import type { Book } from '@/models/Book';
import { useLibraryStore } from '@/state/libraryStore';
import { getBookRepository } from '@/repositories';
import {
  DEFAULT_DAILY_GOAL_MINUTES,
  MAX_DAILY_GOAL_MINUTES,
  MIN_DAILY_GOAL_MINUTES,
  type ReadingDaySummary,
  buildRecentDaysSeries,
  clampDailyGoalMinutes,
  computeStreaksAndGoal,
  mergeReadingDays,
} from '@/services/reading/readingStats';
import { useThemeContext } from '@/theme/ThemeContext';
import { useTranslation } from '@/i18n/useTranslation';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

type DailyTotals = Record<string, number>;
type DailyProgress = Record<string, { pages: number; words: number }>;

function formatDurationSeconds(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export default function StatisticsScreen() {
  const { colors } = useThemeContext();
  const { t, tPlural } = useTranslation();
  const layout = useResponsiveLayout();
  const { books } = useLibraryStore();
  const [dailyRows, setDailyRows] = useState<ReadingDaySummary[]>([]);
  const [dailyTotals, setDailyTotals] = useState<DailyTotals>({});
  const [dailyProgress, setDailyProgress] = useState<DailyProgress>({});
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(DEFAULT_DAILY_GOAL_MINUTES);
  const [totalTime, setTotalTime] = useState(0);

  const loadStats = useCallback(async () => {
    const repo = getBookRepository();
    const [rows, daily, activity, savedGoal, progress] = await Promise.all([
      repo.getReadingDays ? repo.getReadingDays() : Promise.resolve([]),
      repo.getPreference<DailyTotals>('readingDailyTotals', {}),
      repo.getPreference<DailyProgress>('readingDailyProgress', {}),
      repo.getPreference<number>('dailyGoalMinutes', DEFAULT_DAILY_GOAL_MINUTES),
      Promise.all(books.map((book) => repo.getReadingProgress(book.id))),
    ]);
    setDailyRows(rows || []);
    setDailyTotals(daily || {});
    setDailyProgress(activity || {});
    setDailyGoalMinutes(clampDailyGoalMinutes(savedGoal));
    setTotalTime(progress.reduce((sum, item) => sum + (item?.timeSpent || 0), 0));
  }, [books]);
  useFocusEffect(useCallback(() => { void loadStats(); }, [loadStats]));

  const updateGoalMinutes = useCallback(async (delta: number) => {
    const next = clampDailyGoalMinutes(dailyGoalMinutes + delta);
    setDailyGoalMinutes(next);
    await getBookRepository().setPreference('dailyGoalMinutes', next);
  }, [dailyGoalMinutes]);

  const mergedDays = useMemo(
    () => mergeReadingDays(dailyRows, dailyTotals, dailyProgress),
    [dailyRows, dailyTotals, dailyProgress]
  );

  const recent30Days = useMemo(
    () => buildRecentDaysSeries(mergedDays, 30),
    [mergedDays]
  );

  const statsSummary = useMemo(
    () => computeStreaksAndGoal(mergedDays, dailyGoalMinutes),
    [mergedDays, dailyGoalMinutes]
  );

  const maxDaySeconds = Math.max(60, ...recent30Days.map((day) => day.seconds));
  const todayEntry = recent30Days[recent30Days.length - 1];
  const todayPages = todayEntry?.pages ?? 0;
  const todayWords = todayEntry?.words ?? 0;
  const thirtyDayPages = recent30Days.reduce((sum, day) => sum + day.pages, 0);
  const currentYear = new Date().getFullYear();
  const isFinished = (book: Book) => Boolean(book.finishedAt) || book.progress >= 100;
  const finishTs = (book: Book) => book.finishedAt || book.lastReadDate;
  const finishedBooks = books.filter(isFinished).length;
  const finishedThisYear = books.filter((book) => {
    if (!isFinished(book)) return false;
    const ts = finishTs(book);
    return Boolean(ts && new Date(ts).getFullYear() === currentYear);
  }).length;
  const todayMinutes = Math.floor(statsSummary.todaySeconds / 60);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
        <LiruneNavButton />
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.text }]}>{t('statistics.title')}</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('statistics.subtitle')}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={[styles.content, layout.pageContainerStyle]}>
        <View style={[styles.goalCard, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <View
            style={[
              styles.goalRingOuter,
              {
                borderColor:
                  statsSummary.goalPercent >= 100 ? colors.success : colors.accent,
              },
            ]}
          >
            <View style={[styles.goalRingInner, { backgroundColor: colors.background }]}>
              <Text style={[styles.goalPercentText, { color: colors.text }]}>
                {statsSummary.goalPercent}%
              </Text>
            </View>
          </View>
          <View style={styles.goalInfo}>
            <Text style={[styles.goalTitle, { color: colors.text }]}>{t('statistics.dailyGoalTitle')}</Text>
            <Text style={[styles.goalSubtitle, { color: colors.textSecondary }]}>
              {t('statistics.dailyGoalProgress', { today: todayMinutes, goal: dailyGoalMinutes })}
            </Text>
            <View style={[styles.goalBarTrack, { backgroundColor: colors.borderSubtle }]}>
              <View
                style={[
                  styles.goalBarFill,
                  {
                    width: `${statsSummary.goalPercent}%`,
                    backgroundColor:
                      statsSummary.goalPercent >= 100 ? colors.success : colors.accent,
                  },
                ]}
              />
            </View>
          </View>
          <View style={styles.stepperRow}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Decrease daily reading goal"
              disabled={dailyGoalMinutes <= MIN_DAILY_GOAL_MINUTES}
              onPress={() => void updateGoalMinutes(-5)}
              style={[styles.stepBtn, { borderColor: colors.borderSubtle, opacity: dailyGoalMinutes <= MIN_DAILY_GOAL_MINUTES ? 0.45 : 1 }]}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>-5m</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Increase daily reading goal"
              disabled={dailyGoalMinutes >= MAX_DAILY_GOAL_MINUTES}
              onPress={() => void updateGoalMinutes(5)}
              style={[styles.stepBtn, { borderColor: colors.borderSubtle, opacity: dailyGoalMinutes >= MAX_DAILY_GOAL_MINUTES ? 0.45 : 1 }]}
            >
              <Text style={[styles.stepBtnText, { color: colors.text }]}>+5m</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.metricGrid}>
          {[
            [t('statistics.readingTime'), formatDurationSeconds(Math.floor(totalTime / 1000))],
            [t('statistics.currentStreak'), tPlural('statistics.dayStreak', statsSummary.currentStreak)],
            [t('statistics.bestStreak'), tPlural('statistics.dayStreak', statsSummary.bestStreak)],
            [t('statistics.finishedYearAll'), `${finishedThisYear} / ${finishedBooks}`],
            [t('statistics.pagesToday30d'), `${todayPages} / ${thirtyDayPages}`],
            [t('statistics.wordsToday'), todayWords.toLocaleString()],
          ].map(([label, value]) => (
            <View key={label} style={[styles.metric, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text>
              <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={[styles.chartCard, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <View style={styles.chartHeaderRow}>
            <Text style={[styles.chartTitle, { color: colors.text }]}>{t('statistics.last30Days')}</Text>
            <Text style={[styles.chartHint, { color: colors.textSecondary }]}>
              {t('statistics.todayPrefix', { duration: formatDurationSeconds(statsSummary.todaySeconds) })}
            </Text>
          </View>
          <View style={styles.chart}>
            {recent30Days.map((day, idx) => {
              const heightPct = day.seconds > 0
                ? Math.max(6, Math.min(100, (day.seconds / maxDaySeconds) * 100))
                : 0;
              const isToday = idx === recent30Days.length - 1;
              return (
                <View key={day.date} style={styles.barColumn}>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: `${heightPct}%`,
                          backgroundColor: isToday ? colors.accent : colors.accent,
                          opacity: isToday ? 1 : 0.72,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
          <View style={styles.axisRow}>
            <Text style={[styles.axisLabel, { color: colors.textSecondary }]}>30d ago</Text>
            <Text style={[styles.axisLabel, { color: colors.textSecondary }]}>15d ago</Text>
            <Text style={[styles.axisLabel, { color: colors.textSecondary }]}>Today</Text>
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
  goalCard: { padding: 14, borderWidth: 1, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalRingOuter: { width: 58, height: 58, borderRadius: 29, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  goalRingInner: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  goalPercentText: { fontSize: 13, fontWeight: '700' },
  goalInfo: { flex: 1, gap: 4 },
  goalTitle: { fontSize: 15, fontWeight: '700' },
  goalSubtitle: { fontSize: 12 },
  goalBarTrack: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 2 },
  goalBarFill: { height: '100%', borderRadius: 3 },
  stepperRow: { flexDirection: 'row', gap: 6 },
  stepBtn: { minWidth: 42, minHeight: 36, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 12, fontWeight: '600' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: { width: '48%', minHeight: 96, padding: 14, borderWidth: 1, borderRadius: 15, justifyContent: 'center' },
  metricValue: { fontSize: 21, fontWeight: '700' },
  metricLabel: { marginTop: 5, fontSize: 12 },
  chartCard: { padding: 16, borderWidth: 1, borderRadius: 16 },
  chartHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartTitle: { fontSize: 15, fontWeight: '700' },
  chartHint: { fontSize: 12 },
  chart: { height: 150, marginTop: 16, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between', gap: 3 },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 4, backgroundColor: 'rgba(128,128,128,0.12)' },
  bar: { width: '100%', borderRadius: 4 },
  axisRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  axisLabel: { fontSize: 11 },
});
