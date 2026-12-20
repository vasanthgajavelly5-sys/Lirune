'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('3.3 Desktop NoveraDB upgrades to v5 with series/finishedAt indexes and Library exposes ComicInfo, Group by series, and Tag filter/edit UI', () => {
  const dbJs = fs.readFileSync(path.join(ROOT, 'js/db.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js/library.js'), 'utf8');

  assert.match(dbJs, /const DB_VERSION = 5;/);
  assert.match(dbJs, /createIndex\('series'/);
  assert.match(dbJs, /createIndex\('finishedAt'/);

  assert.match(html, /id="sort-menu-btn"/);
  assert.match(html, /id="sort-group-series-opt"/);
  assert.doesNotMatch(html, /id="group-series-btn"/);
  assert.match(html, /id="tag-filter-bar"/);

  assert.match(libraryJs, /ComicInfo\\\.xml/);
  assert.match(libraryJs, /opfSubjects/);
  assert.match(libraryJs, /groupBySeries/);
  assert.match(libraryJs, /renderTagFilterBar/);
  assert.match(libraryJs, /if \(!seriesA && seriesB\) return 1;/);
  assert.match(libraryJs, /details-quick-tag-input/);
  assert.match(libraryJs, /tag-chip-remove/);
});
