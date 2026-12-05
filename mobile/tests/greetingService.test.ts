import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  getGreetingPeriod,
  isWelcomeBack,
  rememberGreeting,
  selectGreeting,
  shouldRefreshGreeting,
} from '../services/greetings/greetingService.ts';

test('greeting periods cross midnight and all boundaries correctly', () => {
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 4, 59)), 'lateNight');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 5, 0)), 'morning');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 12, 0)), 'afternoon');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 17, 0)), 'evening');
  assert.equal(getGreetingPeriod(new Date(2026, 0, 1, 21, 0)), 'lateNight');
});

test('greeting context uses empty and in-progress library state honestly', () => {
  const morning = new Date(2026, 0, 1, 8, 0);
  assert.match(selectGreeting({ empty: true, returning: false, inProgress: false }, morning).title, /next favourite story/i);
  assert.match(selectGreeting({ empty: false, returning: true, inProgress: true }, morning).title, /pick up where you left off/i);
});

test('recent greeting state prevents repeats and advances session count', () => {
  const morning = new Date(2026, 0, 1, 8, 0);
  const first = selectGreeting({ empty: false, returning: false, inProgress: false }, morning);
  const remembered = rememberGreeting({}, first.title, morning);
  const second = selectGreeting({ empty: false, returning: false, inProgress: false }, morning, remembered);
  assert.equal(remembered.sessionCount, 1);
  assert.notEqual(first.title, second.title);
});

test('greetings refresh on a local date or period change, not every foreground event', () => {
  const evening = new Date(2026, 0, 1, 18, 0);
  const greeting = selectGreeting({ empty: false, returning: false, inProgress: false }, evening);
  const persisted = rememberGreeting({}, greeting.title, evening);

  assert.equal(shouldRefreshGreeting(greeting, new Date(2026, 0, 1, 19, 0), persisted), false);
  assert.equal(shouldRefreshGreeting(greeting, new Date(2026, 0, 1, 21, 0), persisted), true);
  assert.equal(shouldRefreshGreeting(greeting, new Date(2026, 0, 2, 19, 0), persisted), true);
});

test('welcome-back threshold is thirty minutes', () => {
  assert.equal(isWelcomeBack(30 * 60 * 1000 - 1), false);
  assert.equal(isWelcomeBack(30 * 60 * 1000), true);
});
