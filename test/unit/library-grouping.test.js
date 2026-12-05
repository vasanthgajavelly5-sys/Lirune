'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Library = require('../../js/library.js');

test('Desktop grouped shelves preserve the selected book order within each group', () => {
  const books = [
    { id: 'later', title: 'Later', series: 'North', seriesIndex: 2, format: 'epub' },
    { id: 'other', title: 'Other', series: 'South', seriesIndex: 1, format: 'pdf' },
    { id: 'earlier', title: 'Earlier', series: 'North', seriesIndex: 1, format: 'epub' },
    { id: 'unassigned', title: 'Unassigned', format: 'txt' },
  ];

  const groups = Library.groupBooksByLabel(books, 'series');
  assert.deepEqual(groups.map(([label]) => label), ['No series', 'North', 'South']);
  assert.deepEqual(groups.find(([label]) => label === 'North')[1].map((book) => book.id), ['later', 'earlier']);
  assert.deepEqual(groups.flatMap(([, items]) => items).map((book) => book.id).sort(), [
    'earlier',
    'later',
    'other',
    'unassigned',
  ]);
});
