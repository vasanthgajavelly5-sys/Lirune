import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getBookRepository } from '@/repositories';
import {
  getGreetingPeriod,
  rememberGreeting,
  selectGreeting,
  type GreetingContent,
  type PersistedGreetingState,
} from '@/services/greetings/greetingService';

const STATE_KEY = 'liruneGreetingState';

export function useLibraryGreeting(context: { empty: boolean; inProgress: boolean }) {
  const [persisted, setPersisted] = useState<PersistedGreetingState>({});
  const [greeting, setGreeting] = useState<GreetingContent>(() =>
    selectGreeting({ ...context, returning: false }, new Date())
  );
  const [welcomeBackToast, setWelcomeBackToast] = useState<string | null>(null);
  const activeSinceRef = useRef(0);
  const contextRef = useRef(context);
  const persistedRef = useRef<PersistedGreetingState>({});
  contextRef.current = context;
  persistedRef.current = persisted;

  useEffect(() => {
    let mounted = true;
    void getBookRepository().getPreference<PersistedGreetingState>(STATE_KEY, {}).then((saved) => {
      if (!mounted) return;
      const now = new Date();
      activeSinceRef.current = now.getTime();
      const absence = saved.lastActive ? now.getTime() - saved.lastActive : 0;
      const returning = absence >= 30 * 60 * 1000;
      const next = selectGreeting({ ...contextRef.current, returning }, now, saved);
      const nextState = rememberGreeting(saved, next.title, now);
      setPersisted(nextState);
      setGreeting(next);
      void getBookRepository().setPreference(STATE_KEY, nextState);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const now = new Date();
    const next = selectGreeting(
      { empty: context.empty, inProgress: context.inProgress, returning: false },
      now,
      persistedRef.current
    );
    setGreeting(next);
  }, [context.empty, context.inProgress, persisted.period, persisted.recent, persisted.sessionCount]);

  useEffect(() => {
    const refresh = (appState: string) => {
      if (appState !== 'active') return;
      const now = new Date();
      const absence = activeSinceRef.current
        ? now.getTime() - activeSinceRef.current
        : now.getTime();
      if (absence >= 30 * 60 * 1000) {
        setWelcomeBackToast('Welcome back. Ready for your next chapter?');
      }
      activeSinceRef.current = now.getTime();
      const next = selectGreeting(
        { ...contextRef.current, returning: absence >= 30 * 60 * 1000 },
        now,
        persistedRef.current
      );
      setGreeting(next);
    };
    const subscription = AppState.addEventListener('change', refresh);
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh('active');
    }, 60 * 60 * 1000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, []);

  return {
    ...greeting,
    periodLabel: getGreetingPeriod(new Date()) === 'lateNight' ? 'Late night' : getGreetingPeriod(new Date()),
    welcomeBackToast,
    dismissWelcomeBackToast: () => setWelcomeBackToast(null),
  };
}
