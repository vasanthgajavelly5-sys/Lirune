import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DAILY_GOAL_MINUTES,
  MAX_DAILY_GOAL_MINUTES,
  MIN_DAILY_GOAL_MINUTES,
  addLocalDays,
  buildRecentDaysSeries,
  clampDailyGoalMinutes,
  computeStreaksAndGoal,
  mergeReadingDays,
  shouldTriggerDailyGoalToast,
  toLocalDayKey,
} from '../services/reading/readingStats.ts';

test('clampDailyGoalMinutes enforces valid bounds and defaults', () => {
  assert.equal(clampDailyGoalMinutes(undefined), DEFAULT_DAILY_GOAL_MINUTES);
  assert.equal(clampDailyGoalMinutes('invalid'), DEFAULT_DAILY_GOAL_MINUTES);
  assert.equal(clampDailyGoalMinutes(0), DEFAULT_DAILY_GOAL_MINUTES);
  assert.equal(clampDailyGoalMinutes(1), MIN_DAILY_GOAL_MINUTES);
  assert.equal(clampDailyGoalMinutes(999), MAX_DAILY_GOAL_MINUTES);
  assert.equal(clampDailyGoalMinutes(25.4), 25);
});

test('addLocalDays preserves calendar days across DST transitions', () => {
  // March US spring-forward window and November fall-back window
  assert.equal(addLocalDays('2026-03-07', 1), '2026-03-08');
  assert.equal(addLocalDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addLocalDays('2026-03-09', -2), '2026-03-07');

  assert.equal(addLocalDays('2026-10-31', 1), '2026-11-01');
  assert.equal(addLocalDays('2026-11-01', 1), '2026-11-02');
  assert.equal(addLocalDays('2026-11-02', -1), '2026-11-01');
});

test('mergeReadingDays deduplicates SQLite reading_days and legacy preference maps', () => {
  const merged = mergeReadingDays(
    [
      { date: '2026-05-01', seconds: 1200, pages: 20, words: 5000 },
      { date: '2026-05-02', seconds: 300, pages: 5, words: 1250 },
    ],
    {
      '2026-05-01': 900 * 1000, // SQLite is higher -> keep 1200s
      '2026-05-02': 600 * 1000, // legacy is higher -> promote to 600s
      '2026-05-03': 450 * 1000, // only in legacy
    },
    {
      '2026-05-02': { pages: 8, words: 2000 },
      '2026-05-03': { pages: 12, words: 3000 },
    }
  );

  assert.deepEqual(merged['2026-05-01'], { date: '2026-05-01', seconds: 1200, pages: 20, words: 5000 });
  assert.deepEqual(merged['2026-05-02'], { date: '2026-05-02', seconds: 600, pages: 8, words: 2000 });
  assert.deepEqual(merged['2026-05-03'], { date: '2026-05-03', seconds: 450, pages: 12, words: 3000 });
});

test('computeStreaksAndGoal calculates current streak, best streak across DST, and daily goal percent', () => {
  const today = new Date(2026, 2, 10, 14, 0, 0); // 2026-03-10
  const merged = mergeReadingDays(
    [
      // Historical 4-day run
      { date: '2026-02-01', seconds: 300, pages: 4, words: 1000 },
      { date: '2026-02-02', seconds: 300, pages: 4, words: 1000 },
      { date: '2026-02-03', seconds: 300, pages: 4, words: 1000 },
      { date: '2026-02-04', seconds: 300, pages: 4, words: 1000 },
      // Current 3-day run spanning 2026-03-08 DST transition
      { date: '2026-03-07', seconds: 600, pages: 10, words: 2500 },
      { date: '2026-03-08', seconds: 600, pages: 10, words: 2500 },
      { date: '2026-03-09', seconds: 600, pages: 10, words: 2500 },
      { date: '2026-03-10', seconds: 900, pages: 15, words: 3750 },
    ],
    {},
    {}
  );

  const summary = computeStreaksAndGoal(merged, 20, today);
  assert.equal(summary.currentStreak, 4);
  assert.equal(summary.bestStreak, 4);
  assert.equal(summary.todaySeconds, 900);
  assert.equal(summary.goalSeconds, 1200);
  assert.equal(summary.goalPercent, 75);
});

test('buildRecentDaysSeries returns 30 consecutive days ending today and caps goal toast once per day', () => {
  const today = new Date(2026, 2, 10, 14, 0, 0);
  const series = buildRecentDaysSeries(
    {
      '2026-03-10': { date: '2026-03-10', seconds: 1500, pages: 10, words: 2500 },
    },
    30,
    today
  );
  assert.equal(series.length, 30);
  assert.equal(series[0].date, addLocalDays(toLocalDayKey(today), -29));
  assert.equal(series[29].date, '2026-03-10');
  assert.equal(series[29].seconds, 1500);

  assert.equal(shouldTriggerDailyGoalToast('', '2026-03-10', 1199, 20), false);
  assert.equal(shouldTriggerDailyGoalToast('', '2026-03-10', 1200, 20), true);
  assert.equal(shouldTriggerDailyGoalToast('2026-03-10', '2026-03-10', 1500, 20), false);
  assert.equal(shouldTriggerDailyGoalToast('2026-03-10', '2026-03-11', 1200, 20), true);
});
