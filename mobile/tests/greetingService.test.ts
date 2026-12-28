import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FOUR_HOURS_MS,
  GREETINGS,
  SITUATIONS,
  getGreetingPeriod,
  markInactive,
  resolveSession,
} from '../services/greetings/greetingService.ts';

test('mobile service exposes the shared approved greeting content', () => {
  assert.deepEqual(GREETINGS.morning.map(greeting => greeting.text), [
    'Good morning, reader!',
    'Morning! Ready for a fresh chapter?',
    'Fresh day, fresh pages!',
    "Let's start the day with a story!",
    'Coffee, quiet, and a good chapter.',
    'A calm morning for reading.',
  ]);
  assert.equal(SITUATIONS.firstLaunch.text, 'Welcome to Lirune!');
  assert.equal(SITUATIONS.completed.text, "Finished a story? What's next?");
  assert.equal(SITUATIONS.unfinished.text, 'Back for another chapter?');
});

test('mobile uses local boundaries and the shared four-hour threshold', () => {
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 4, 59)), 'lateNight');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 5, 0)), 'morning');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 12, 0)), 'afternoon');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 17, 0)), 'evening');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 21, 0)), 'lateNight');
  assert.equal(FOUR_HOURS_MS, 4 * 60 * 60 * 1000);
});

test('mobile initialization and foreground lifecycle update across time periods even with unfinished books', () => {
  const start = new Date(2026, 0, 1, 8, 0);
  const firstEver = resolveSession({ books: [] }, start, {}, 'cold-launch');
  assert.equal(firstEver.text, 'Welcome to Lirune!');

  const resumed = markInactive(firstEver.state, new Date(start.getTime() + 1000));
  const shortReturn = resolveSession(
    { books: [{ progress: 45, availability: 'available' }] },
    new Date(start.getTime() + 60 * 60 * 1000),
    resumed.state,
    'cold-launch'
  );
  assert.equal(shortReturn.id, firstEver.id);

  const samePeriodReturn = resolveSession(
    { books: [] },
    new Date(2026, 0, 1, 11, 59),
    markInactive(resolveSession({ books: [] }, new Date(2026, 0, 1, 6, 0), shortReturn.state, 'm1').state, new Date(2026, 0, 1, 6, 5)).state,
    'm1'
  );
  assert.equal(samePeriodReturn.text, 'Hey, welcome back!');

  const nightSession = resolveSession(
    { books: [{ progress: 50, availability: 'available' }] },
    new Date(2026, 0, 1, 20, 0),
    samePeriodReturn.state,
    'evening-launch'
  );
  assert.equal(nightSession.period, 'evening');

  const morningNextDay = resolveSession(
    { books: [{ progress: 50, availability: 'available' }] },
    new Date(2026, 0, 2, 10, 0),
    nightSession.state,
    'evening-launch'
  );
  assert.equal(morningNextDay.period, 'morning');
  assert.ok(GREETINGS.morning.some((g) => g.text === morningNextDay.text));
});
