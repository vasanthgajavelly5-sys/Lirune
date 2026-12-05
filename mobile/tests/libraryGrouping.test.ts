import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Book } from '../models/Book.ts';
import {
  buildLibraryListItems,
  getLibraryGroupLabel,
  LIBRARY_SORT_OPTIONS,
} from '../services/library/grouping.ts';

function makeBook(
  id: string,
  format: Book['format'],
  metadata?: Book['metadata']
): Book {
  return {
    id,
    title: id,
    author: 'Author',
    format,
    uri: '',
    fileSize: 0,
    coverColor: '',
    progress: 0,
    isFavorite: false,
    collectionIds: [],
    dateAdded: 0,
    availability: 'available',
    metadata,
  };
}

test('Library grouping controls retain every sort criterion and use explicit labels', () => {
  assert.deepEqual(
    LIBRARY_SORT_OPTIONS.map((option) => option.id),
    ['recent', 'title', 'author', 'progress', 'format', 'series', 'added']
  );
  assert.equal(getLibraryGroupLabel('off'), 'Default order');
  assert.equal(getLibraryGroupLabel('format'), 'By format');
  assert.equal(getLibraryGroupLabel('series'), 'By series');
});

test('Grouped Library lists keep the selected sort order within series and include unassigned books', () => {
  const sortedBooks = [
    makeBook('second', 'epub', { series: 'North', seriesIndex: 2 }),
    makeBook('other', 'pdf', { series: 'South', seriesIndex: 1 }),
    makeBook('first', 'epub', { series: 'North', seriesIndex: 1 }),
    makeBook('unassigned', 'txt'),
  ];

  const items = buildLibraryListItems(sortedBooks, 'series');
  const northBooks = items.flatMap((item) =>
    item.kind === 'book' && item.book.metadata?.series === 'North' ? [item.book.id] : []
  );

  assert.deepEqual(northBooks, ['second', 'first']);
  assert.ok(items.some((item) => item.kind === 'header' && item.label === 'No series'));
  assert.equal(items.filter((item) => item.kind === 'book').length, sortedBooks.length);
});

test('Format grouping uses deterministic headers and preserves input order for each format', () => {
  const books = [
    makeBook('epub-first', 'epub'),
    makeBook('txt-only', 'txt'),
    makeBook('epub-second', 'epub'),
  ];

  const items = buildLibraryListItems(books, 'format');
  assert.deepEqual(items.filter((item) => item.kind === 'header').map((item) => item.label), ['EPUB', 'TXT']);
  assert.deepEqual(
    items.filter((item) => item.kind === 'book').map((item) => item.book?.id),
    ['epub-first', 'epub-second', 'txt-only']
  );
});
