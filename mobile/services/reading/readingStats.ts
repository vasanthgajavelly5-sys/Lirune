/**
 * Lirune Reader Mobile — Reading Goals, Streaks, and DST-safe Daily Aggregation
 */

export const DEFAULT_DAILY_GOAL_MINUTES = 20;
export const MIN_DAILY_GOAL_MINUTES = 5;
export const MAX_DAILY_GOAL_MINUTES = 360;

export interface ReadingDaySummary {
  date: string;
  seconds: number;
  pages: number;
  words: number;
}

export function clampDailyGoalMinutes(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_DAILY_GOAL_MINUTES;
  return Math.max(MIN_DAILY_GOAL_MINUTES, Math.min(MAX_DAILY_GOAL_MINUTES, Math.round(num)));
}

/** Formats a local calendar day as YYYY-MM-DD in the user's current local timezone. */
export function toLocalDayKey(input: number | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Shifts a YYYY-MM-DD local calendar key by `deltaDays` safely across DST transitions. */
export function addLocalDays(dayKey: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) return dayKey;
  const anchor = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
  anchor.setDate(anchor.getDate() + deltaDays);
  return toLocalDayKey(anchor);
}

/**
 * Merges rows from SQLite `reading_days` and legacy `readingDailyTotals` /
 * `readingDailyProgress` preferences without double-counting duplicate dates.
 */
export function mergeReadingDays(
  rows: ReadingDaySummary[],
  legacyTotals: Record<string, number> | null | undefined,
  legacyProgress: Record<string, { pages?: number; words?: number }> | null | undefined
): Record<string, ReadingDaySummary> {
  const merged: Record<string, ReadingDaySummary> = {};

  for (const row of rows) {
    if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue;
    merged[row.date] = {
      date: row.date,
      seconds: Math.max(0, Math.round(Number(row.seconds) || 0)),
      pages: Math.max(0, Math.round(Number(row.pages) || 0)),
      words: Math.max(0, Math.round(Number(row.words) || 0)),
    };
  }

  for (const [dateKey, ms] of Object.entries(legacyTotals || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const legacySec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const existing = merged[dateKey];
    if (!existing) {
      merged[dateKey] = { date: dateKey, seconds: legacySec, pages: 0, words: 0 };
    } else if (legacySec > existing.seconds) {
      existing.seconds = legacySec;
    }
  }

  for (const [dateKey, prog] of Object.entries(legacyProgress || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const legacyPages = Math.max(0, Math.round(Number(prog?.pages) || 0));
    const legacyWords = Math.max(0, Math.round(Number(prog?.words) || 0));
    const existing = merged[dateKey];
    if (!existing) {
      merged[dateKey] = { date: dateKey, seconds: 0, pages: legacyPages, words: legacyWords };
    } else {
      if (legacyPages > existing.pages) existing.pages = legacyPages;
      if (legacyWords > existing.words) existing.words = legacyWords;
    }
  }

  return merged;
}

export function buildRecentDaysSeries(
  daysMap: Record<string, ReadingDaySummary>,
  numDays = 30,
  todayDate: Date = new Date()
): ReadingDaySummary[] {
  const todayKey = toLocalDayKey(todayDate);
  const series: ReadingDaySummary[] = [];
  for (let offset = numDays - 1; offset >= 0; offset--) {
    const dateKey = addLocalDays(todayKey, -offset);
    series.push(daysMap[dateKey] || { date: dateKey, seconds: 0, pages: 0, words: 0 });
  }
  return series;
}

export function computeStreaksAndGoal(
  daysMap: Record<string, ReadingDaySummary>,
  goalMinutes: number,
  todayDate: Date = new Date()
): {
  currentStreak: number;
  bestStreak: number;
  todaySeconds: number;
  goalSeconds: number;
  goalPercent: number;
} {
  const todayKey = toLocalDayKey(todayDate);
  const clampedGoalMins = clampDailyGoalMinutes(goalMinutes);
  const goalSeconds = clampedGoalMins * 60;
  const todaySeconds = daysMap[todayKey]?.seconds || 0;
  const goalPercent = goalSeconds > 0 ? Math.min(100, Math.round((todaySeconds / goalSeconds) * 100)) : 0;

  let currentStreak = 0;
  let cursor = (daysMap[todayKey]?.seconds || 0) > 0 ? todayKey : addLocalDays(todayKey, -1);
  while ((daysMap[cursor]?.seconds || 0) > 0 && currentStreak < 3660) {
    currentStreak++;
    cursor = addLocalDays(cursor, -1);
  }

  const activeDates = Object.values(daysMap)
    .filter((d) => d.seconds > 0)
    .map((d) => d.date)
    .sort();

  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const date of activeDates) {
    if (prevDate && addLocalDays(prevDate, 1) === date) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDate = date;
  }

  return { currentStreak, bestStreak, todaySeconds, goalSeconds, goalPercent };
}

export function shouldTriggerDailyGoalToast(
  lastCelebratedDay: string | null | undefined,
  todayKey: string,
  todaySeconds: number,
  goalMinutes: number
): boolean {
  const goalSec = clampDailyGoalMinutes(goalMinutes) * 60;
  if (goalSec <= 0 || todaySeconds < goalSec) return false;
  return lastCelebratedDay !== todayKey;
}
