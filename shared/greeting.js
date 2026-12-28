const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const STORAGE_KEY = 'liruneGreetingState';
const PERIOD_ORDER = ['morning', 'afternoon', 'evening', 'lateNight'];

const PERIODS = {
  morning: { start: 5, end: 12 },
  afternoon: { start: 12, end: 17 },
  evening: { start: 17, end: 21 },
  lateNight: { start: 21, end: 5 }
};

const GREETINGS = {
  morning: [
    { id: 'morning-1', text: 'Good morning, reader!' },
    { id: 'morning-2', text: 'Morning! Ready for a fresh chapter?' },
    { id: 'morning-3', text: 'Fresh day, fresh pages!' },
    { id: 'morning-4', text: "Let's start the day with a story!" },
    { id: 'morning-5', text: 'Coffee, quiet, and a good chapter.' },
    { id: 'morning-6', text: 'A calm morning for reading.' }
  ],
  afternoon: [
    { id: 'afternoon-1', text: 'Good afternoon!' },
    { id: 'afternoon-2', text: "Hey, reader! What's next?" },
    { id: 'afternoon-3', text: 'Time for a few good pages!' },
    { id: 'afternoon-4', text: 'Your next chapter awaits!' },
    { id: 'afternoon-5', text: 'Taking a reading break?' },
    { id: 'afternoon-6', text: 'Afternoon pages, zero rush.' }
  ],
  evening: [
    { id: 'evening-1', text: 'Good evening, reader!' },
    { id: 'evening-2', text: "Evening! Let's get reading!" },
    { id: 'evening-3', text: 'Ready for a little story time?' },
    { id: 'evening-4', text: "Another chapter? Let's go!" },
    { id: 'evening-5', text: 'Unwinding with a chapter tonight?' },
    { id: 'evening-6', text: 'Quiet evening, good company.' }
  ],
  lateNight: [
    { id: 'late-night-1', text: 'Hello, night owl!' },
    { id: 'late-night-2', text: "Still up? Let's read!" },
    { id: 'late-night-3', text: 'One more chapter?' },
    { id: 'late-night-4', text: "Late-night pages, let's go!" },
    { id: 'late-night-5', text: 'Quiet hours, calm reading.' },
    { id: 'late-night-6', text: 'Just one more chapter before sleep?' }
  ]
};

const SITUATIONS = {
  firstLaunch: { id: 'first-launch', text: 'Welcome to Lirune!' },
  returning: { id: 'returning', text: 'Hey, welcome back!' },
  returningLateNight: { id: 'returning-late-night', text: 'Back again, night owl!' },
  unfinished: { id: 'unfinished', text: 'Back for another chapter?' },
  completed: { id: 'completed', text: "Finished a story? What's next?" },
  empty: { id: 'empty', text: 'Ready for your first chapter?' }
};

const GREETING_BY_ID = new Map(
  [...Object.values(GREETINGS).flat(), ...Object.values(SITUATIONS)]
    .map(greeting => [greeting.id, greeting])
);
const GREETING_BY_TEXT = new Map([
  ...[...Object.values(GREETINGS).flat(), ...Object.values(SITUATIONS)]
    .map(greeting => [greeting.text, greeting.id]),
  ['Morning! Ready for a fresh chapter ?', 'morning-2'],
  ["Hey, reader! What's next ?", 'afternoon-2'],
  ['Ready for a little story time ?', 'evening-3'],
  ["Another chapter ? Let's go!", 'evening-4'],
  ["Still up ? Let's read!", 'late-night-2'],
  ['One more chapter ?', 'late-night-3'],
  ['Back for another chapter ?', 'unfinished'],
  ["Finished a story ? What's next ?", 'completed'],
  ['Ready for your first chapter ?', 'empty']
]);

let sessionSequence = 0;

function createSessionId() {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID();
  sessionSequence += 1;
  if (typeof cryptoApi?.getRandomValues === 'function') {
    const bytes = new Uint32Array(2);
    cryptoApi.getRandomValues(bytes);
    return `${Date.now()}-${sessionSequence}-${bytes[0].toString(36)}${bytes[1].toString(36)}`;
  }
  return `${Date.now()}-${sessionSequence}`;
}

let activeSessionId = createSessionId();

function getSessionId() {
  return activeSessionId;
}

function getGreetingPeriod(date) {
  const hour = date.getHours();
  if (hour >= PERIODS.morning.start && hour < PERIODS.morning.end) return 'morning';
  if (hour >= PERIODS.afternoon.start && hour < PERIODS.afternoon.end) return 'afternoon';
  if (hour >= PERIODS.evening.start && hour < PERIODS.evening.end) return 'evening';
  return 'lateNight';
}

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function hasPreviousVisit(state) {
  return state.hasLaunched === true
    || Number(state.sessionCount) > 0
    || Number(state.lastVisitAt) > 0
    || Number(state.lastActiveAt) > 0
    || Number(state.lastActive) > 0
    || Boolean(state.activeGreetingId)
    || Boolean(state.title);
}

function getPreviousVisitAt(state) {
  return Number(state.lastVisitAt)
    || Number(state.lastActiveAt)
    || Number(state.lastActive)
    || 0;
}

function getLastActiveAt(state) {
  return Number(state.inactiveAt)
    || Number(state.lastActiveAt)
    || Number(state.lastActive)
    || Number(state.lastVisitAt)
    || 0;
}

function getGreetingIdFromLegacyState(state) {
  if (GREETING_BY_ID.has(state.lastGreetingId)) return state.lastGreetingId;
  if (GREETING_BY_ID.has(state.activeGreetingId)) return state.activeGreetingId;
  if (GREETING_BY_TEXT.has(state.title)) return GREETING_BY_TEXT.get(state.title);
  if (Array.isArray(state.recent)) {
    for (const text of state.recent) {
      if (GREETING_BY_TEXT.has(text)) return GREETING_BY_TEXT.get(text);
    }
  }
  return null;
}

function normalizeState(persisted) {
  const source = persisted && typeof persisted === 'object' && !Array.isArray(persisted)
    ? persisted
    : {};
  const legacySessionCount = Math.max(0, Number(source.sessionCount) || 0);
  const rotationPositions = {};

  PERIOD_ORDER.forEach((period, index) => {
    const savedPosition = Number(source.rotationPositions?.[period]);
    rotationPositions[period] = Number.isInteger(savedPosition) && savedPosition >= 0
      ? savedPosition % GREETINGS[period].length
      : (legacySessionCount + index) % GREETINGS[period].length;
  });

  const hasSavedUsedToday = Array.isArray(source.usedToday);
  const usedToday = hasSavedUsedToday
    ? source.usedToday.filter(id => GREETING_BY_ID.has(id))
    : [];
  const legacyUsedToday = Array.isArray(source.recent)
    ? source.recent.map(text => GREETING_BY_TEXT.get(text)).filter(Boolean)
    : [];

  return {
    ...source,
    sessionCount: legacySessionCount,
    lastGreetingId: getGreetingIdFromLegacyState(source),
    lastActiveAt: Number(source.lastActiveAt) || Number(source.lastActive) || 0,
    lastVisitAt: getPreviousVisitAt(source),
    rotationPositions,
    usedToday: hasSavedUsedToday ? usedToday : legacyUsedToday,
    activeSessionId: typeof source.activeSessionId === 'string' ? source.activeSessionId : null,
    activeGreetingId: GREETING_BY_ID.has(source.activeGreetingId) ? source.activeGreetingId : null
  };
}

function prepareLocalDay(state, date) {
  const localDateKey = getLocalDateKey(date);
  const timezoneOffset = date.getTimezoneOffset();
  const sameCurrentDay = state.localDateKey === localDateKey
    && state.timezoneOffset === timezoneOffset;
  const sameLegacyDay = !state.localDateKey
    && state.localDate === date.toDateString()
    && state.timezoneOffset === undefined;

  return {
    ...state,
    localDateKey,
    timezoneOffset,
    usedToday: sameCurrentDay || sameLegacyDay ? state.usedToday : []
  };
}

function getBooksContext(books, previousVisitAt) {
  const libraryBooks = (Array.isArray(books) ? books : [])
    .filter(book => String(book?.format || '').toLowerCase() !== 'zip');
  const normalizedBooks = libraryBooks.map(book => {
    const progressValue = Number(book?.progressPercent ?? book?.progress);
    const lastReadAt = Number(book?.lastReadAt ?? book?.lastReadDate ?? book?.lastRead);
    return {
      progress: Number.isFinite(progressValue) ? progressValue : 0,
      lastReadAt: Number.isFinite(lastReadAt) ? lastReadAt : 0,
      resumable: book?.availability !== 'missing'
        && book?.availability !== 'needs-migration'
        && book?.available !== false
    };
  });

  return {
    empty: normalizedBooks.length === 0,
    completedSinceLastVisit: previousVisitAt > 0
      && normalizedBooks.some(book => book.progress >= 100 && book.lastReadAt > previousVisitAt),
    hasResumableUnfinishedBook: normalizedBooks.some(book =>
      book.resumable && book.progress > 0 && book.progress < 100
    )
  };
}

function chooseGreeting(context, period, returning, state, previousPeriod) {
  if (!hasPreviousVisit(state)) return SITUATIONS.firstLaunch;

  const booksContext = getBooksContext(context.books, getPreviousVisitAt(state));
  if (booksContext.completedSinceLastVisit) return SITUATIONS.completed;

  const periodChanged = Boolean(previousPeriod && previousPeriod !== period);
  const pool = GREETINGS[period];
  const position = state.rotationPositions[period] % pool.length;
  const ordered = pool.slice(position).concat(pool.slice(0, position));
  const hasShownPeriodGreeting = ordered.some(greeting => state.usedToday.includes(greeting.id));

  if (booksContext.empty) {
    if (returning && !periodChanged) {
      const returnGreeting = period === 'lateNight' ? SITUATIONS.returningLateNight : SITUATIONS.returning;
      if (!state.usedToday.includes(returnGreeting.id)) return returnGreeting;
    }
    if (!periodChanged && !state.usedToday.includes(SITUATIONS.empty.id)) return SITUATIONS.empty;
  } else if (!periodChanged) {
    if (returning) {
      const returnGreeting = period === 'lateNight' ? SITUATIONS.returningLateNight : SITUATIONS.returning;
      if (state.lastGreetingId !== returnGreeting.id && !state.usedToday.includes(returnGreeting.id)) {
        return returnGreeting;
      }
    }
    if (
      booksContext.hasResumableUnfinishedBook
      && hasShownPeriodGreeting
      && state.lastGreetingId !== SITUATIONS.unfinished.id
      && !state.usedToday.includes(SITUATIONS.unfinished.id)
    ) {
      return SITUATIONS.unfinished;
    }
  }

  const unusedToday = ordered.filter(greeting => !state.usedToday.includes(greeting.id));
  const preferred = unusedToday.find(greeting => greeting.id !== state.lastGreetingId);
  return preferred
    || ordered.find(greeting => greeting.id !== state.lastGreetingId)
    || ordered[0];
}

function makeResult(state, changed, started) {
  const greeting = GREETING_BY_ID.get(state.activeGreetingId);
  if (!greeting) throw new Error('Persisted greeting state has no approved active greeting');

  return {
    id: greeting.id,
    text: greeting.text,
    period: state.activePeriod,
    state,
    changed,
    started
  };
}

function startSession(context, date, state, sessionId, absenceMs) {
  const previousPeriod = state.activePeriod || null;
  const dayState = prepareLocalDay(state, date);
  const period = getGreetingPeriod(date);
  const returning = hasPreviousVisit(dayState) && absenceMs >= FOUR_HOURS_MS;
  const greeting = chooseGreeting(context, period, returning, dayState, previousPeriod);
  const rotationPositions = { ...dayState.rotationPositions };
  const usedToday = [...dayState.usedToday];

  if (GREETINGS[period].some(candidate => candidate.id === greeting.id)) {
    const selectedIndex = GREETINGS[period].findIndex(candidate => candidate.id === greeting.id);
    rotationPositions[period] = (selectedIndex + 1) % GREETINGS[period].length;
  }
  if (!usedToday.includes(greeting.id)) usedToday.push(greeting.id);

  const timestamp = date.getTime();
  const nextState = {
    ...dayState,
    hasLaunched: true,
    sessionCount: dayState.sessionCount + 1,
    lastActiveAt: timestamp,
    lastVisitAt: timestamp,
    inactiveAt: null,
    activeSessionId: sessionId,
    activeGreetingId: greeting.id,
    activePeriod: period,
    lastGreetingId: greeting.id,
    rotationPositions,
    usedToday
  };

  return makeResult(nextState, true, true);
}

function resolveSession(context, date, persisted, sessionId = activeSessionId) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new TypeError('Greeting selection requires a valid local Date');
  }

  const original = persisted && typeof persisted === 'object' ? persisted : {};
  const state = normalizeState(original);
  const isSameSession = state.activeSessionId === sessionId && state.activeGreetingId;
  const currentPeriod = getGreetingPeriod(date);
  const currentDateKey = getLocalDateKey(date);
  const periodOrDayChanged = Boolean(
    (state.activePeriod && state.activePeriod !== currentPeriod)
    || (state.localDateKey && state.localDateKey !== currentDateKey)
  );

  if (isSameSession) {
    const absenceMs = state.inactiveAt
      ? Math.max(0, date.getTime() - Number(state.inactiveAt))
      : 0;
    if ((state.inactiveAt && absenceMs >= FOUR_HOURS_MS) || periodOrDayChanged) {
      const nextSessionId = sessionId === activeSessionId ? createSession() : sessionId;
      return startSession(context, date, state, nextSessionId, absenceMs);
    }

    if (state.inactiveAt) {
      const dayState = prepareLocalDay(state, date);
      const usedToday = [...dayState.usedToday];
      if (!usedToday.includes(state.activeGreetingId)) usedToday.push(state.activeGreetingId);
      const resumedState = {
        ...dayState,
        usedToday,
        inactiveAt: null,
        lastActiveAt: date.getTime()
      };
      return makeResult(
        resumedState,
        JSON.stringify(original) !== JSON.stringify(resumedState),
        false
      );
    }

    const normalizedChanged = JSON.stringify(original) !== JSON.stringify(state);
    return makeResult(state, normalizedChanged, false);
  }

  const lastActiveAt = getLastActiveAt(state);
  const absenceMs = lastActiveAt > 0 ? Math.max(0, date.getTime() - lastActiveAt) : 0;
  return startSession(context, date, state, sessionId, absenceMs);
}

function markInactive(persisted, date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new TypeError('Greeting lifecycle requires a valid local Date');
  }

  const original = persisted && typeof persisted === 'object' ? persisted : {};
  const state = normalizeState(original);
  if (!state.activeSessionId || !state.activeGreetingId || state.inactiveAt) {
    return {
      state,
      changed: JSON.stringify(original) !== JSON.stringify(state)
    };
  }

  const nextState = {
    ...prepareLocalDay(state, date),
    inactiveAt: date.getTime(),
    lastActiveAt: date.getTime()
  };
  return {
    state: nextState,
    changed: JSON.stringify(original) !== JSON.stringify(nextState)
  };
}

function createSession() {
  activeSessionId = createSessionId();
  return activeSessionId;
}

const LiruneGreetings = {
  FOUR_HOURS_MS,
  STORAGE_KEY,
  PERIODS,
  GREETINGS,
  SITUATIONS,
  getGreetingPeriod,
  getLocalDateKey,
  getSessionId,
  createSession,
  resolveSession,
  markInactive,
  getBooksContext
};

if (typeof window !== 'undefined') window.LiruneGreetings = LiruneGreetings;
if (typeof module !== 'undefined' && module.exports) module.exports = LiruneGreetings;
