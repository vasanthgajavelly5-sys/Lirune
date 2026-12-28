const test = require('node:test');
const assert = require('node:assert/strict');
const Greetings = require('../../js/greeting.js');

const EMPTY_PROGRESS_BOOK = {
  progress: 0,
  lastReadDate: 0,
  availability: 'available'
};

const APPROVED_PERIOD_COPY = {
  morning: [
    'Good morning, reader!',
    'Morning! Ready for a fresh chapter?',
    'Fresh day, fresh pages!',
    "Let's start the day with a story!",
    'Coffee, quiet, and a good chapter.',
    'A calm morning for reading.'
  ],
  afternoon: [
    'Good afternoon!',
    "Hey, reader! What's next?",
    'Time for a few good pages!',
    'Your next chapter awaits!',
    'Taking a reading break?',
    'Afternoon pages, zero rush.'
  ],
  evening: [
    'Good evening, reader!',
    "Evening! Let's get reading!",
    'Ready for a little story time?',
    "Another chapter? Let's go!",
    'Unwinding with a chapter tonight?',
    'Quiet evening, good company.'
  ],
  lateNight: [
    'Hello, night owl!',
    "Still up? Let's read!",
    'One more chapter?',
    "Late-night pages, let's go!",
    'Quiet hours, calm reading.',
    'Just one more chapter before sleep?'
  ]
};

const APPROVED_SITUATION_COPY = [
  'Welcome to Lirune!',
  'Hey, welcome back!',
  'Back again, night owl!',
  'Back for another chapter?',
  "Finished a story? What's next?",
  'Ready for your first chapter?'
];

function firstVisit(date = new Date(2026, 0, 1, 8, 0)) {
  return Greetings.resolveSession({ books: [] }, date, {}, 'first-session');
}

function newSession(state, date, books = [EMPTY_PROGRESS_BOOK], id = 'next-session') {
  return Greetings.resolveSession({ books }, date, state, id);
}

test('all displayed copy is the approved period and situation content', () => {
  for (const [period, approved] of Object.entries(APPROVED_PERIOD_COPY)) {
    assert.deepEqual(Greetings.GREETINGS[period].map(item => item.text), approved);
  }
  assert.deepEqual(
    Object.values(Greetings.SITUATIONS).map(item => item.text),
    APPROVED_SITUATION_COPY
  );
});

test('local time boundaries and midnight rollover select the correct periods', () => {
  const cases = [
    [4, 59, 'lateNight'],
    [5, 0, 'morning'],
    [11, 59, 'morning'],
    [12, 0, 'afternoon'],
    [16, 59, 'afternoon'],
    [17, 0, 'evening'],
    [20, 59, 'evening'],
    [21, 0, 'lateNight']
  ];

  for (const [hour, minute, expected] of cases) {
    assert.equal(Greetings.getGreetingPeriod(new Date(2026, 0, 1, hour, minute)), expected);
  }
  assert.equal(Greetings.getGreetingPeriod(new Date(2026, 0, 2, 0, 1)), 'lateNight');
});

test('first-ever launch takes precedence and an existing empty Library gets its approved prompt', () => {
  const time = new Date(2026, 0, 1, 8, 0);
  const first = Greetings.resolveSession({ books: [] }, time, {}, 'first');
  assert.equal(first.text, 'Welcome to Lirune!');

  const empty = newSession(first.state, new Date(2026, 0, 1, 9, 0), [], 'second');
  assert.equal(empty.text, 'Ready for your first chapter?');
});

test('completion, time-of-day transitions with unfinished books, and same-period return follow precedence', () => {
  const start = new Date(2026, 0, 1, 8, 0);
  const initial = firstVisit(start).state;
  const fiveHoursLater = new Date(2026, 0, 1, 13, 0);

  const completedAndUnfinished = newSession(initial, fiveHoursLater, [
    { progress: 100, lastReadDate: start.getTime() + 60 * 60 * 1000, availability: 'available' },
    { progress: 36, lastReadDate: start.getTime() + 30 * 60 * 1000, availability: 'available' }
  ]);
  assert.equal(completedAndUnfinished.text, "Finished a story? What's next?");

  // Crossing from evening (20:00) to next morning (10:00) must change with time even with unfinished books.
  const evening = newSession(initial, new Date(2026, 0, 1, 20, 0), [
    { progress: 36, lastReadDate: start.getTime() + 30 * 60 * 1000, availability: 'available' }
  ], 'evening-1');
  assert.equal(evening.period, 'evening');
  assert.ok(APPROVED_PERIOD_COPY.evening.includes(evening.text));

  // Same evening return can offer "Back for another chapter?" once, then rotates evening greetings again.
  const sameEveningUnfinished = newSession(evening.state, new Date(2026, 0, 1, 20, 30), [
    { progress: 42, lastReadDate: start.getTime() + 40 * 60 * 1000, availability: 'available' }
  ], 'evening-2');
  assert.equal(sameEveningUnfinished.text, 'Back for another chapter?');

  const nextMorningUnfinished = newSession(sameEveningUnfinished.state, new Date(2026, 0, 2, 10, 0), [
    { progress: 45, lastReadDate: start.getTime() + 50 * 60 * 1000, availability: 'available' }
  ], 'morning-next');
  assert.equal(nextMorningUnfinished.period, 'morning');
  assert.ok(APPROVED_PERIOD_COPY.morning.includes(nextMorningUnfinished.text));

  // Same-period 4h absence on an empty/idle library uses returning copy once per day, then prompt on next visit.
  const fiveAm = newSession(firstVisit(new Date(2026, 0, 2, 5, 0)).state, new Date(2026, 0, 2, 5, 10), [], 'm-early');
  assert.equal(fiveAm.text, 'Ready for your first chapter?');
  const inactiveFiveAm = Greetings.markInactive(fiveAm.state, new Date(2026, 0, 2, 5, 11)).state;
  const tenThirtyAm = newSession(inactiveFiveAm, new Date(2026, 0, 2, 10, 30), [], 'm-return');
  assert.equal(tenThirtyAm.text, 'Hey, welcome back!');
});

test('only available, genuinely unfinished books count as resumable', () => {
  const date = new Date(2026, 0, 1, 9, 0);
  const previous = firstVisit(new Date(2026, 0, 1, 8, 0)).state;
  const missingBook = newSession(previous, date, [
    { progress: 35, lastReadDate: date.getTime(), availability: 'missing' }
  ]);
  assert.notEqual(missingBook.text, 'Back for another chapter?');

  const noSavedProgress = newSession(previous, date, [
    { progress: 0, availability: 'available' }
  ]);
  assert.notEqual(noSavedProgress.text, 'Back for another chapter?');
});

test('ZIP containers do not make an otherwise empty Library non-empty', () => {
  assert.deepEqual(
    Greetings.getBooksContext([
      { format: 'zip', progress: 45, availability: 'available' }
    ], 1),
    {
      empty: true,
      completedSinceLastVisit: false,
      hasResumableUnfinishedBook: false
    }
  );
});

test('completion requires a saved completion timestamp after the previous visit', () => {
  const start = new Date(2026, 0, 1, 8, 0);
  const previous = firstVisit(start).state;
  const staleCompletion = newSession(previous, new Date(2026, 0, 1, 9, 0), [
    { progress: 100, lastReadDate: start.getTime(), availability: 'available' }
  ]);
  assert.notEqual(staleCompletion.text, "Finished a story ? What's next ?");
});

test('each period rotates independently and prefers unused copy for the local day', () => {
  const start = new Date(2026, 0, 1, 8, 0);
  let state = firstVisit(start).state;
  const used = new Set();

  for (let index = 1; index <= 6; index += 1) {
    const result = newSession(
      state,
      new Date(2026, 0, 1, 8, index),
      [EMPTY_PROGRESS_BOOK],
      `morning-${index}`
    );
    assert.equal(result.period, 'morning');
    assert.equal(used.has(result.id), false);
    used.add(result.id);
    state = JSON.parse(JSON.stringify(result.state));
  }

  assert.equal(used.size, 6);
  const morningPosition = state.rotationPositions.morning;
  const inactive = Greetings.markInactive(state, new Date(2026, 0, 1, 12, 59));
  const afternoon = newSession(
    inactive.state,
    new Date(2026, 0, 1, 13, 0),
    [EMPTY_PROGRESS_BOOK],
    'afternoon-session'
  );
  assert.equal(afternoon.period, 'afternoon');
  assert.equal(afternoon.id, 'afternoon-2');
  assert.equal(afternoon.state.rotationPositions.morning, morningPosition);
});

test('same-session renders update when time period changes and stay stable within the same period', () => {
  const start = new Date(2026, 0, 1, 8, 0);
  const first = newSession(firstVisit(start).state, start, [EMPTY_PROGRESS_BOOK], 'active-session');
  const samePeriod = Greetings.resolveSession(
    { books: [{ progress: 45, availability: 'available' }] },
    new Date(2026, 0, 1, 9, 30),
    first.state,
    'active-session'
  );

  assert.equal(samePeriod.id, first.id);
  assert.equal(samePeriod.text, first.text);
  assert.equal(samePeriod.started, false);

  const crossedToEvening = Greetings.resolveSession(
    { books: [{ progress: 45, availability: 'available' }] },
    new Date(2026, 0, 1, 18, 0),
    samePeriod.state,
    'active-session'
  );
  assert.equal(crossedToEvening.period, 'evening');
  assert.equal(crossedToEvening.started, true);
  assert.ok(APPROVED_PERIOD_COPY.evening.includes(crossedToEvening.text));
});

test('a cold launch starts a new session without inventing a four-hour return', () => {
  const first = firstVisit();
  const next = newSession(
    first.state,
    new Date(2026, 0, 1, 8, 5),
    [EMPTY_PROGRESS_BOOK],
    'cold-launch'
  );

  assert.equal(next.started, true);
  assert.notEqual(next.text, 'Hey, welcome back!');
  assert.notEqual(next.id, first.id);
});

test('foreground after four hours starts a new greeting session at the exact threshold', () => {
  const start = new Date(2026, 0, 1, 6, 0);
  const activeSessionId = Greetings.getSessionId();
  const current = Greetings.resolveSession(
    { books: [EMPTY_PROGRESS_BOOK] },
    start,
    firstVisit(start).state
  );
  assert.equal(current.state.activeSessionId, activeSessionId);
  const inactive = Greetings.markInactive(current.state, new Date(start.getTime() + 1000));

  const underThreshold = Greetings.resolveSession(
    { books: [EMPTY_PROGRESS_BOOK] },
    new Date(start.getTime() + Greetings.FOUR_HOURS_MS + 999),
    inactive.state
  );
  assert.equal(underThreshold.id, current.id);

  const atThreshold = Greetings.resolveSession(
    { books: [EMPTY_PROGRESS_BOOK] },
    new Date(start.getTime() + Greetings.FOUR_HOURS_MS + 1000),
    inactive.state
  );
  assert.equal(atThreshold.text, 'Hey, welcome back!');
  assert.equal(atThreshold.started, true);
  assert.notEqual(atThreshold.state.activeSessionId, activeSessionId);
  assert.equal(Greetings.getSessionId(), atThreshold.state.activeSessionId);

  // Returning >= 4h later into a NEW time period leads with that new period's greeting.
  const crossedToAfternoon = Greetings.resolveSession(
    { books: [EMPTY_PROGRESS_BOOK] },
    new Date(2026, 0, 1, 14, 30),
    Greetings.markInactive(atThreshold.state, new Date(2026, 0, 1, 10, 5)).state,
    atThreshold.state.activeSessionId
  );
  assert.equal(crossedToAfternoon.period, 'afternoon');
  assert.ok(APPROVED_PERIOD_COPY.afternoon.includes(crossedToAfternoon.text));
});

test('midnight and timezone changes reset daily use without resetting period positions', () => {
  const start = new Date(2026, 0, 1, 23, 59);
  const current = newSession(firstVisit(start).state, start, [EMPTY_PROGRESS_BOOK], 'night-session');
  const nextDay = newSession(
    current.state,
    new Date(2026, 0, 2, 0, 1),
    [EMPTY_PROGRESS_BOOK],
    'after-midnight'
  );
  assert.equal(nextDay.period, 'lateNight');
  assert.deepEqual(nextDay.state.usedToday, [nextDay.id]);

  const timezoneState = {
    ...current.state,
    timezoneOffset: current.state.timezoneOffset + 60,
    usedToday: ['morning-1', 'morning-2']
  };
  const inactive = Greetings.markInactive(
    timezoneState,
    new Date(2026, 0, 1, 23, 59, 15)
  );
  const timezoneChanged = Greetings.resolveSession(
    { books: [EMPTY_PROGRESS_BOOK] },
    new Date(2026, 0, 1, 23, 59, 30),
    inactive.state,
    'night-session'
  );
  assert.equal(timezoneChanged.id, current.id);
  assert.deepEqual(timezoneChanged.state.usedToday, [current.id]);
  assert.deepEqual(
    timezoneChanged.state.rotationPositions,
    timezoneState.rotationPositions
  );
});

test('greeting and rotation state survive serialization and legacy state is migrated', () => {
  const date = new Date(2026, 0, 1, 8, 0);
  const first = newSession(firstVisit(date).state, date, [EMPTY_PROGRESS_BOOK], 'saved-session');
  const restored = JSON.parse(JSON.stringify(first.state));
  const same = Greetings.resolveSession(
    { books: [EMPTY_PROGRESS_BOOK] },
    date,
    restored,
    'saved-session'
  );
  assert.equal(same.id, first.id);

  const legacy = Greetings.resolveSession(
    { books: [EMPTY_PROGRESS_BOOK] },
    new Date(2026, 0, 1, 9, 0),
    { sessionCount: 6, lastActive: date.getTime(), recent: ['Good morning, reader!'] },
    'upgraded-session'
  );
  assert.equal(legacy.state.rotationPositions.morning, 2);
  assert.equal(legacy.id, 'morning-2');

  // Legacy "Back for another chapter ?" state with unfinished book transitions to morning next day.
  const migratedMorning = Greetings.resolveSession(
    { books: [{ progress: 50, lastReadDate: date.getTime(), availability: 'available' }] },
    new Date(2026, 0, 2, 10, 0),
    { sessionCount: 4, activePeriod: 'evening', localDateKey: '2026-01-01', activeGreetingId: 'unfinished', lastGreetingId: 'unfinished', title: 'Back for another chapter ?' },
    'next-day'
  );
  assert.equal(migratedMorning.period, 'morning');
  assert.ok(APPROVED_PERIOD_COPY.morning.includes(migratedMorning.text));
});
