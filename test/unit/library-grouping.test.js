'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { groupBooks } = require('../../shared/libraryGrouping.js');

const NOW = new Date(2026, 11, 21, 12).getTime();
const atDay = (daysAgo) => new Date(2026, 11, 21 - daysAgo, 12).getTime();

test('Library grouping buckets every sort mode without losing order or book identity', () => {
  const books = [
    { id: 'z', title: 'Zebra', author: 'éLODIE', format: 'pdf', progressPercent: 100, finishedAt: 1, lastReadDate: atDay(0), dateAdded: atDay(0) },
    { id: 'a', title: 'Apple', author: 'Élodie', format: 'epub', progressPercent: 30, lastReadDate: atDay(1), dateAdded: atDay(1) },
    { id: 'other', title: '123 Notes', author: '', format: 'epub', progressPercent: 0, dateAdded: atDay(20) },
  ];
  const modes = ['recent', 'added', 'title', 'author', 'type', 'series', 'progress'];

  for (const mode of modes) {
    const groups = groupBooks(books, mode, NOW);
    assert.deepEqual(
      groups.flatMap((group) => group.items.map((book) => book.id)).sort(),
      books.map((book) => book.id).sort()
    );
  }

  assert.deepEqual(groupBooks(books, 'recent', NOW).map((group) => group.title), ['Today', 'Yesterday', 'Never read']);
  assert.deepEqual(groupBooks(books, 'added', NOW).map((group) => group.title), ['Today', 'Yesterday', 'Earlier this month']);
  assert.deepEqual(groupBooks(books, 'title', NOW).map((group) => group.title), ['Z', 'A', 'Other']);
  assert.equal(groupBooks(books, 'author', NOW)[0].items.length, 2);
  assert.deepEqual(groupBooks(books, 'progress', NOW).map((group) => group.title), ['Finished', 'In progress', 'Not started']);
});

test('Series groups use normalized existing metadata and keep standalone books', () => {
  const books = [
    { id: 'b', title: 'Book 2', metadata: { series: 'Saga', seriesIndex: 2 } },
    { id: 'a', title: 'Book 1', metadata: { series: 'Saga', seriesIndex: 1 } },
    { id: 'solo', title: 'Single' },
  ];
  const groups = groupBooks(books, 'series');
  assert.deepEqual(groups.map((group) => group.title), ['Saga', 'Standalone']);
  assert.deepEqual(groups[0].items.map((book) => book.id), ['a', 'b']);
  assert.equal(groups.flatMap((group) => group.items).length, books.length);
});
