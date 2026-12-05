export type GreetingPeriod = 'morning' | 'afternoon' | 'evening' | 'lateNight';

export interface GreetingContext {
  empty: boolean;
  returning: boolean;
  inProgress: boolean;
}

export interface PersistedGreetingState {
  recent?: string[];
  sessionCount?: number;
  lastActive?: number;
  period?: GreetingPeriod;
  localDate?: string;
}

export interface GreetingContent {
  period: GreetingPeriod;
  title: string;
  supporting: string;
}

export const WELCOME_BACK_AFTER_MS = 30 * 60 * 1000;

export function isWelcomeBack(absenceMs: number): boolean {
  return absenceMs >= WELCOME_BACK_AFTER_MS;
}

export function getGreetingPeriod(date: Date): GreetingPeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'lateNight';
}

export function shouldRefreshGreeting(
  current: GreetingContent,
  date: Date,
  persisted: PersistedGreetingState
): boolean {
  return current.period !== getGreetingPeriod(date) || persisted.localDate !== date.toDateString();
}

const POOLS: Record<GreetingPeriod, string[]> = {
  morning: ['Good morning!', 'Morning! Ready for a fresh chapter?', 'New day, new pages.', 'Start your day with a good story.'],
  afternoon: ['Good afternoon!', 'Taking a little reading break?', 'Your next chapter is calling.', 'Pause the day. Pick up a book.'],
  evening: ['Good evening!', 'Time to unwind with a good read.', 'Evening reads just hit different.', 'Settle in. Your next chapter is waiting.'],
  lateNight: ['Still up for one more chapter?', 'Late-night reading mode: on.', 'Quiet hours, good stories.', 'A little reading before calling it a night?'],
};

const WELCOME_BACK = [
  'Welcome back!',
  'Hey, good to see you again.',
  'Back for another chapter?',
  'Your books are waiting.',
];

function hashSeed(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

export function selectGreeting(
  context: GreetingContext,
  date: Date,
  persisted: PersistedGreetingState = {}
): GreetingContent {
  const period = getGreetingPeriod(date);
  const recent = Array.isArray(persisted.recent) ? persisted.recent : [];
  let candidates: string[];

  if (context.empty) {
    candidates = [period === 'morning'
      ? 'Good morning! Your next favourite story starts here.'
      : period === 'afternoon'
        ? 'Good afternoon! Your next favourite story starts here.'
        : period === 'evening'
          ? 'Good evening! A new story starts with your first book.'
          : 'Late-night reading mode: on. Add a book to begin.'];
  } else if (context.returning && context.inProgress) {
    candidates = [period === 'morning'
      ? 'Good morning! Ready to pick up where you left off?'
      : period === 'evening'
        ? 'Welcome back. Evening reads just hit different.'
        : period === 'lateNight'
          ? 'Late-night reading mode: on. One more chapter?'
          : 'Welcome back. Ready for the next chapter?'];
  } else if (context.returning) {
    candidates = WELCOME_BACK;
  } else {
    candidates = POOLS[period];
  }

  let title = candidates[
    hashSeed(`${date.toDateString()}:${date.getHours()}:${persisted.sessionCount || 0}`) % candidates.length
  ];
  if (recent.includes(title) && candidates.length > 1) {
    title = candidates[(candidates.indexOf(title) + 1) % candidates.length];
  }

  return {
    period,
    title,
    supporting: context.empty
      ? 'Import a book or open a supported file to begin.'
      : context.inProgress
        ? 'Your current chapter is ready when you are.'
        : 'Choose a book and make a little reading time.',
  };
}

export function rememberGreeting(
  persisted: PersistedGreetingState,
  title: string,
  date: Date
): PersistedGreetingState {
  const recent = Array.isArray(persisted.recent) ? persisted.recent : [];
  return {
    ...persisted,
    recent: [title, ...recent.filter(value => value !== title)].slice(0, 3),
    sessionCount: (persisted.sessionCount || 0) + 1,
    lastActive: date.getTime(),
    period: getGreetingPeriod(date),
    localDate: date.toDateString(),
  };
}
