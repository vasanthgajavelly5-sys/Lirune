'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('3.2 Desktop UI & Library expose Finished filter, Mark as Finished/Unread with Undo toast, and Continue Reading exclusion', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js/library.js'), 'utf8');
  const utilsJs = fs.readFileSync(path.join(ROOT, 'js/utils.js'), 'utf8');
  const settingsUiJs = fs.readFileSync(path.join(ROOT, 'js/settingsUI.js'), 'utf8');

  assert.match(html, /<option value="finished">Finished<\/option>/);
  assert.match(html, /id="ctx-toggle-read"/);
  assert.match(html, /id="details-toggle-read-btn"/);

  assert.match(utilsJs, /toast-action-btn/);
  assert.match(utilsJs, /action\.label/);

  assert.match(libraryJs, /function isBookFinished\(book\)/);
  assert.match(libraryJs, /async function toggleBookFinished\(bookId, nextFinished\)/);
  assert.match(libraryJs, /currentFilter === 'finished' && !finished/);
  assert.match(libraryJs, /!isBookFinished\(b\)[\s\S]*?lastRead > 0/);
  assert.match(libraryJs, /label:\s*'Undo'/);
  assert.match(libraryJs, /finishedAt:/);

  assert.match(settingsUiJs, /Boolean\(book\.finishedAt\) \|\| Number\(book\.progressPercent\) >= 100/);
  assert.match(settingsUiJs, /book\.finishedAt \|\| book\.lastReadDate/);
});
