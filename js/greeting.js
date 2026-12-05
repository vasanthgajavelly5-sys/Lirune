const LiruneGreetings = (() => {
  const STATE_KEY = 'liruneGreetingState';
  const PERIODS = {
    morning: { start: 5, end: 12 },
    afternoon: { start: 12, end: 17 },
    evening: { start: 17, end: 21 },
    lateNight: { start: 21, end: 24 }
  };
  const MESSAGES = {
    morning: ['Good morning!', 'Morning! Ready for a fresh chapter?', 'New day, new pages.', 'Start your day with a good story.'],
    afternoon: ['Good afternoon!', 'Taking a little reading break?', 'Your next chapter is calling.', 'Pause the day. Pick up a book.'],
    evening: ['Good evening!', 'Time to unwind with a good read.', 'Evening reads just hit different.', 'Settle in. Your next chapter is waiting.'],
    lateNight: ['Still up for one more chapter?', 'Late-night reading mode: on.', 'Quiet hours, good stories.', 'A little reading before calling it a night?']
  };
  const WELCOME_BACK = [
    'Welcome back!',
    'Hey, good to see you again.',
    'Back for another chapter?',
    'Your books are waiting.',
    'Ready to pick up where you left off?'
  ];

  function getPeriod(date) {
    const hour = date.getHours();
    if (hour >= PERIODS.morning.start && hour < PERIODS.morning.end) return 'morning';
    if (hour >= PERIODS.afternoon.start && hour < PERIODS.afternoon.end) return 'afternoon';
    if (hour >= PERIODS.evening.start && hour < PERIODS.evening.end) return 'evening';
    return 'lateNight';
  }

  function hashSeed(value) {
    let hash = 0;
    for (let i = 0; i < value.length; i += 1) {
      hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
  }

  function readState(storage) {
    try {
      const raw = (storage || localStorage).getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveState(state, storage) {
    try {
      (storage || localStorage).setItem(STATE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function select(context, now, storage) {
    const state = readState(storage);
    const period = getPeriod(now);
    const empty = Boolean(context.empty);
    const returning = Boolean(context.returning);
    const inProgress = Boolean(context.inProgress);
    let candidates;
    let title;

    if (empty) {
      title = period === 'morning'
        ? 'Good morning! Your next favourite story starts here.'
        : period === 'afternoon'
          ? 'Good afternoon! Your next favourite story starts here.'
          : period === 'evening'
            ? 'Good evening! A new story starts with your first book.'
            : 'Late-night reading mode: on. Add a book to begin.';
      candidates = [title];
    } else if (returning && inProgress) {
      title = period === 'morning'
        ? 'Good morning! Ready to pick up where you left off?'
        : period === 'evening'
          ? 'Welcome back. Evening reads just hit different.'
          : period === 'lateNight'
            ? 'Late-night reading mode: on. One more chapter?'
            : 'Welcome back. Ready for the next chapter?';
      candidates = [title];
    } else if (returning) {
      candidates = WELCOME_BACK;
      title = candidates[hashSeed(`${now.toDateString()}:${state.sessionCount || 0}`) % candidates.length];
    } else {
      candidates = MESSAGES[period];
      title = candidates[hashSeed(`${now.toDateString()}:${now.getHours()}:${state.sessionCount || 0}`) % candidates.length];
    }

    const recent = Array.isArray(state.recent) ? state.recent : [];
    if (recent.includes(title) && candidates.length > 1) {
      title = candidates[(candidates.indexOf(title) + 1) % candidates.length];
    }

    const supporting = empty
      ? 'Import a book or open a supported file to begin.'
      : inProgress
        ? 'Your current chapter is ready when you are.'
        : 'Choose a book and make a little reading time.';

    return { period, title, supporting, state: { ...state, recent: [title, ...recent.filter(v => v !== title)].slice(0, 3) } };
  }

  function refresh(context, now, storage) {
    const date = now || new Date();
    const current = readState(storage);
    const period = getPeriod(date);
    const empty = Boolean(context.empty);
    const inProgress = Boolean(context.inProgress);
    if (
      current.title &&
      current.period === period &&
      current.localDate === date.toDateString() &&
      current.empty === empty &&
      current.inProgress === inProgress &&
      !context.returning
    ) {
      return {
        period,
        title: current.title,
        supporting: empty
          ? 'Import a book or open a supported file to begin.'
          : inProgress
            ? 'Your current chapter is ready when you are.'
            : 'Choose a book and make a little reading time.'
      };
    }

    const result = select(context, date, storage);
    const nextState = {
      ...result.state,
      sessionCount: (result.state.sessionCount || 0) + 1,
      lastActive: date.getTime(),
      localDate: date.toDateString(),
      period,
      title: result.title,
      empty,
      inProgress
    };
    saveState(nextState, storage);
    return { period: result.period, title: result.title, supporting: result.supporting };
  }

  function clear(storage) {
    try {
      (storage || localStorage).removeItem(STATE_KEY);
    } catch (_) {}
  }

  return { PERIODS, MESSAGES, getPeriod, select, refresh, clear };
})();

if (typeof window !== 'undefined') window.LiruneGreetings = LiruneGreetings;
if (typeof module !== 'undefined' && module.exports) module.exports = LiruneGreetings;
