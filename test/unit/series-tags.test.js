'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('Desktop keeps stored tag editing while Library supports series grouping without a tag filter', () => {
  const dbJs = fs.readFileSync(path.join(ROOT, 'js/db.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js/library.js'), 'utf8');

  assert.match(dbJs, /const DB_VERSION = 5;/);
  assert.match(dbJs, /createIndex\('series'/);
  assert.match(dbJs, /createIndex\('finishedAt'/);

  assert.match(html, /id="sort-menu-btn"/);
  assert.match(html, /id="sort-group-series-opt"/);
  assert.doesNotMatch(html, /id="group-series-btn"/);
  assert.doesNotMatch(html, /id="tag-filter-bar"/);

  assert.match(libraryJs, /ComicInfo\\\.xml/);
  assert.match(libraryJs, /opfSubjects/);
  assert.match(libraryJs, /groupBySeries/);
  assert.doesNotMatch(libraryJs, /renderTagFilterBar/);
  assert.match(libraryJs, /if \(!seriesA && seriesB\) return 1;/);
  assert.match(libraryJs, /details-quick-tag-input/);
  assert.match(libraryJs, /tag-chip-remove/);
});
