import GreetingEngine from '../../../shared/greeting.js';

export type {
  GreetingBook,
  GreetingPeriod,
  GreetingResult,
  PersistedGreetingState,
} from '../../../shared/greeting.js';

export const FOUR_HOURS_MS = GreetingEngine.FOUR_HOURS_MS;
export const STORAGE_KEY = GreetingEngine.STORAGE_KEY;
export const GREETINGS = GreetingEngine.GREETINGS;
export const SITUATIONS = GreetingEngine.SITUATIONS;
export const getGreetingPeriod = GreetingEngine.getGreetingPeriod;
export const getSessionId = GreetingEngine.getSessionId;
export const createSession = GreetingEngine.createSession;
export const resolveSession = GreetingEngine.resolveSession;
export const markInactive = GreetingEngine.markInactive;
export const getBooksContext = GreetingEngine.getBooksContext;
