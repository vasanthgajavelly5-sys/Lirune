import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { AppState } from 'react-native';
import { getBookRepository } from '@/repositories';
import { logger } from '@/utils/logger';
import {
  getSessionId,
  markInactive,
  resolveSession,
  STORAGE_KEY,
  type GreetingBook,
  type GreetingResult,
  type PersistedGreetingState,
} from '@/services/greetings/greetingService';

const TAG = 'LibraryGreeting';

interface LibraryGreetingOptions {
  books: readonly GreetingBook[];
  enabled: boolean;
}

function queueGreetingState(
  state: PersistedGreetingState,
  saveQueueRef: MutableRefObject<Promise<void>>
) {
  saveQueueRef.current = saveQueueRef.current
    .then(() => getBookRepository().setPreference(STORAGE_KEY, state))
    .catch((error: unknown) => {
      logger.warn(TAG, 'Failed to save greeting preferences', error);
    });
}

function applyGreetingResult(
  result: GreetingResult,
  persistedRef: MutableRefObject<PersistedGreetingState>,
  greetingRef: MutableRefObject<GreetingResult | null>,
  saveQueueRef: MutableRefObject<Promise<void>>,
  setGreeting: Dispatch<SetStateAction<GreetingResult | null>>
) {
  persistedRef.current = result.state;
  if (result.changed) queueGreetingState(result.state, saveQueueRef);
  if (greetingRef.current?.id !== result.id) {
    greetingRef.current = result;
    setGreeting(result);
  }
}

export function useLibraryGreeting({ books, enabled }: LibraryGreetingOptions) {
  const [greeting, setGreeting] = useState<GreetingResult | null>(null);
  const booksRef = useRef(books);
  const greetingRef = useRef<GreetingResult | null>(null);
  const persistedRef = useRef<PersistedGreetingState>({});
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const initializedRef = useRef(false);

  booksRef.current = books;

  useEffect(() => {
    if (!enabled || initializedRef.current) return undefined;
    let mounted = true;

    const initialize = async () => {
      try {
        const saved = await getBookRepository().getPreference<PersistedGreetingState>(
          STORAGE_KEY,
          {}
        );
        if (!mounted) return;

        const result = resolveSession(
          { books: booksRef.current },
          new Date(),
          saved,
          getSessionId()
        );
        initializedRef.current = true;
        applyGreetingResult(result, persistedRef, greetingRef, saveQueueRef, setGreeting);
      } catch (error) {
        logger.error(TAG, 'Failed to initialize Library greeting', error);
      }
    };

    void initialize();
    return () => {
      mounted = false;
    };
  }, [enabled]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (appState) => {
      if (!initializedRef.current) return;

      const now = new Date();
      if (appState !== 'active') {
        const result = markInactive(persistedRef.current, now);
        persistedRef.current = result.state;
        if (result.changed) queueGreetingState(result.state, saveQueueRef);
        return;
      }

      const result = resolveSession(
        { books: booksRef.current },
        now,
        persistedRef.current,
        getSessionId()
      );
      applyGreetingResult(result, persistedRef, greetingRef, saveQueueRef, setGreeting);
    });

    const interval = setInterval(() => {
      if (!initializedRef.current || AppState.currentState !== 'active') return;
      const result = resolveSession(
        { books: booksRef.current },
        new Date(),
        persistedRef.current,
        getSessionId()
      );
      applyGreetingResult(result, persistedRef, greetingRef, saveQueueRef, setGreeting);
    }, 60_000);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, []);

  return greeting?.text ?? '';
}
