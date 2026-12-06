import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY_SORT_OPTIONS } from '../services/library/grouping.ts';

test('Library sort options retain every sort criterion', () => {
  assert.deepEqual(
    LIBRARY_SORT_OPTIONS.map((option) => option.id),
    ['recent', 'title', 'author', 'progress', 'format', 'series', 'added']
  );
});
