const test = require('node:test');
const assert = require('node:assert/strict');
const Greetings = require('../../js/greeting.js');

test('time periods respect central morning to late-night boundaries', () => {
  assert.equal(Greetings.getPeriod(new Date(2026, 0, 1, 4, 59)), 'lateNight');
  assert.equal(Greetings.getPeriod(new Date(2026, 0, 1, 5, 0)), 'morning');
  assert.equal(Greetings.getPeriod(new Date(2026, 0, 1, 12, 0)), 'afternoon');
  assert.equal(Greetings.getPeriod(new Date(2026, 0, 1, 17, 0)), 'evening');
  assert.equal(Greetings.getPeriod(new Date(2026, 0, 1, 21, 0)), 'lateNight');
});

test('empty and returning contexts produce contextual greetings', () => {
  const morning = new Date(2026, 0, 1, 8, 0);
  assert.match(Greetings.refresh({ empty: true, returning: false, inProgress: false }, morning).title, /next favourite story/i);
  assert.match(Greetings.refresh({ empty: false, returning: true, inProgress: true }, morning).title, /pick up where you left off/i);
});

test('refresh keeps its greeting stable on focus and rotates on a new local day', () => {
  const storage = {
    value: null,
    getItem() { return this.value; },
    setItem(_key, value) { this.value = value; },
  };
  const context = { empty: false, returning: false, inProgress: false };
  const first = Greetings.refresh(context, new Date(2026, 0, 1, 8, 0), storage);
  const focusedAgain = Greetings.refresh(context, new Date(2026, 0, 1, 8, 0), storage);
  const nextDay = Greetings.refresh(context, new Date(2026, 0, 2, 8, 0), storage);

  assert.equal(first.title, focusedAgain.title);
  assert.notEqual(first.title, nextDay.title);
});

test('greeting refreshes when local period or library context changes', () => {
  const storage = {
    value: null,
    getItem() { return this.value; },
    setItem(_key, value) { this.value = value; },
  };
  const first = Greetings.refresh(
    { empty: false, returning: false, inProgress: false },
    new Date(2026, 0, 1, 8, 0),
    storage
  );
  const afternoon = Greetings.refresh(
    { empty: false, returning: false, inProgress: false },
    new Date(2026, 0, 1, 12, 0),
    storage
  );
  const empty = Greetings.refresh(
    { empty: true, returning: false, inProgress: false },
    new Date(2026, 0, 1, 12, 0),
    storage
  );

  assert.notEqual(first.title, afternoon.title);
  assert.match(empty.title, /next favourite story/i);
});
