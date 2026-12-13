export type GreetingPeriod = 'morning' | 'afternoon' | 'evening' | 'lateNight';

export interface GreetingBook {
  format?: string;
  progress?: number;
  progressPercent?: number;
  lastReadAt?: number;
  lastReadDate?: number;
  lastRead?: number;
  availability?: 'available' | 'missing' | 'needs-migration';
  available?: boolean;
}

export interface PersistedGreetingState {
  hasLaunched?: boolean;
  sessionCount?: number;
  lastActiveAt?: number;
  lastVisitAt?: number;
  inactiveAt?: number | null;
  activeSessionId?: string | null;
  activeGreetingId?: string | null;
  lastGreetingId?: string | null;
  activePeriod?: GreetingPeriod;
  localDateKey?: string;
  localDate?: string;
  timezoneOffset?: number;
  rotationPositions?: Partial<Record<GreetingPeriod, number>>;
  usedToday?: string[];
  recent?: string[];
  lastActive?: number;
  title?: string;
  [key: string]: unknown;
}

export interface GreetingResult {
  id: string;
  text: string;
  period: GreetingPeriod;
  state: PersistedGreetingState;
  changed: boolean;
  started: boolean;
}

export interface GreetingLifecycleResult {
  state: PersistedGreetingState;
  changed: boolean;
}

export interface GreetingEngine {
  readonly FOUR_HOURS_MS: number;
  readonly STORAGE_KEY: string;
  readonly PERIODS: Record<GreetingPeriod, { start: number; end: number }>;
  readonly GREETINGS: Record<GreetingPeriod, ReadonlyArray<{ id: string; text: string }>>;
  readonly SITUATIONS: Record<string, { id: string; text: string }>;
  getGreetingPeriod(date: Date): GreetingPeriod;
  getLocalDateKey(date: Date): string;
  getSessionId(): string;
  createSession(): string;
  resolveSession(
    context: { books?: readonly GreetingBook[] },
    date: Date,
    persisted: PersistedGreetingState,
    sessionId?: string
  ): GreetingResult;
  markInactive(persisted: PersistedGreetingState, date: Date): GreetingLifecycleResult;
  getBooksContext(books: readonly GreetingBook[], previousVisitAt: number): {
    empty: boolean;
    completedSinceLastVisit: boolean;
    hasResumableUnfinishedBook: boolean;
  };
}

declare const LiruneGreetings: GreetingEngine;
export default LiruneGreetings;
export const FOUR_HOURS_MS: number;
export const STORAGE_KEY: string;
export const PERIODS: GreetingEngine['PERIODS'];
export const GREETINGS: GreetingEngine['GREETINGS'];
export const SITUATIONS: GreetingEngine['SITUATIONS'];
export const getGreetingPeriod: GreetingEngine['getGreetingPeriod'];
export const getLocalDateKey: GreetingEngine['getLocalDateKey'];
export const getSessionId: GreetingEngine['getSessionId'];
export const createSession: GreetingEngine['createSession'];
export const resolveSession: GreetingEngine['resolveSession'];
export const markInactive: GreetingEngine['markInactive'];
export const getBooksContext: GreetingEngine['getBooksContext'];
