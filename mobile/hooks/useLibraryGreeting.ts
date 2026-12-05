import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getBookRepository } from '@/repositories';
import { logger } from '@/utils/logger';
import {
  getGreetingPeriod,
  isWelcomeBack,
  rememberGreeting,
  selectGreeting,
  shouldRefreshGreeting,
  type GreetingContent,
  type PersistedGreetingState,
} from '@/services/greetings/greetingService';

const STATE_KEY = 'liruneGreetingState';
const TAG = 'LibraryGreeting';

export function useLibraryGreeting(context: { empty: boolean; inProgress: boolean }) {
  const [persisted, setPersisted] = useState<PersistedGreetingState>({});
  const [greeting, setGreeting] = useState<GreetingContent>(() =>
    selectGreeting({ ...context, returning: false }, new Date())
  );
  const [welcomeBackToast, setWelcomeBackToast] = useState<string | null>(null);
  const contextRef = useRef(context);
  const greetingRef = useRef(greeting);
  const persistedRef = useRef<PersistedGreetingState>({});
  const returningRef = useRef(false);
  const initializedRef = useRef(false);
  const inactiveAtRef = useRef<number | null>(null);

  contextRef.current = context;
  greetingRef.current = greeting;
  persistedRef.current = persisted;

  useEffect(() => {
    let mounted = true;

    const save = async (state: PersistedGreetingState) => {
      try {
        await getBookRepository().setPreference(STATE_KEY, state);
      } catch (error) {
        logger.warn(TAG, 'Failed to save greeting preferences', error);
      }
    };

    const subscription = AppState.addEventListener('change', (appState) => {
      if (appState !== 'active') {
        if (initializedRef.current && inactiveAtRef.current === null) {
          const inactiveAt = Date.now();
          inactiveAtRef.current = inactiveAt;
          const nextState = { ...persistedRef.current, lastActive: inactiveAt };
          persistedRef.current = nextState;
          setPersisted(nextState);
          void save(nextState);
        }
        return;
      }

      if (!initializedRef.current) return;

      const now = new Date();
      const nowMs = now.getTime();
      const absence = inactiveAtRef.current !== null
        ? nowMs - inactiveAtRef.current
        : nowMs - (persistedRef.current.lastActive || nowMs);
      const returning = isWelcomeBack(absence);
      inactiveAtRef.current = null;
      returningRef.current = returning;

      if (returning) {
        setWelcomeBackToast('Welcome back. Ready for your next chapter?');
      }

      if (!returning && !shouldRefreshGreeting(greetingRef.current, now, persistedRef.current)) {
        const nextState = { ...persistedRef.current, lastActive: nowMs };
        persistedRef.current = nextState;
        setPersisted(nextState);
        void save(nextState);
        return;
      }

      const nextGreeting = selectGreeting(
        { ...contextRef.current, returning },
        now,
        persistedRef.current
      );
      const nextState = rememberGreeting(persistedRef.current, nextGreeting.title, now);
      persistedRef.current = nextState;
      greetingRef.current = nextGreeting;
      setGreeting(nextGreeting);
      setPersisted(nextState);
      void save(nextState);
    });

    const initialize = async () => {
      try {
        const saved = await getBookRepository().getPreference<PersistedGreetingState>(STATE_KEY, {});
        if (!mounted) return;

        const now = new Date();
        const absence = saved.lastActive ? now.getTime() - saved.lastActive : 0;
        const returning = isWelcomeBack(absence);
        const nextGreeting = selectGreeting(
          { ...contextRef.current, returning },
          now,
          saved
        );
        const nextState = rememberGreeting(saved, nextGreeting.title, now);

        initializedRef.current = true;
        returningRef.current = returning;
        persistedRef.current = nextState;
        greetingRef.current = nextGreeting;
        setPersisted(nextState);
        setGreeting(nextGreeting);
        if (returning) setWelcomeBackToast('Welcome back. Ready for your next chapter?');
        await save(nextState);
      } catch (error) {
        logger.warn(TAG, 'Failed to load greeting preferences', error);
        initializedRef.current = true;
      }
    };

    void initialize();
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const now = new Date();
    const nextGreeting = selectGreeting(
      {
        empty: context.empty,
        inProgress: context.inProgress,
        returning: returningRef.current,
      },
      now,
      persistedRef.current
    );
    greetingRef.current = nextGreeting;
    setGreeting(nextGreeting);
  }, [context.empty, context.inProgress]);

  const period = getGreetingPeriod(new Date());
  return {
    ...greeting,
    periodLabel: period === 'lateNight' ? 'Late night' : period,
    welcomeBackToast,
    dismissWelcomeBackToast: () => setWelcomeBackToast(null),
  };
}
