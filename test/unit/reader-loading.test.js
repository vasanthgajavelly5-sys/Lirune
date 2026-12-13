'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');

test('reader opening states use the approved minimal loading copy across platforms', () => {
  const desktopHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(root, 'js', 'library.js'), 'utf8');
  assert.match(desktopHtml, /aria-label="Opening book\.\.\."/);
  assert.match(desktopHtml, /id="reader-loading-text">Opening book\.\.\.<\/p>/);
  assert.doesNotMatch(desktopHtml, /id="storage-open-overlay"/, 'Legacy modal storage-open overlay must stay removed');
  assert.doesNotMatch(libraryJs, /showStorageOpenOverlay/, 'Library must route open loading through minimal Reader.showLoading');

  for (const reader of ['EpubReaderView.tsx', 'TxtReaderView.tsx', 'PdfReaderView.tsx', 'HtmlReaderView.tsx']) {
    const source = fs.readFileSync(path.join(root, 'mobile', 'components', 'reader', reader), 'utf8');
    assert.match(source, /Opening book\.\.\./, `${reader} must show the approved loading copy`);
    assert.doesNotMatch(source, /Opening book…|Loading document…/, `${reader} must not show legacy status copy`);
    assert.match(source, /ActivityIndicator size="small"/, `${reader} must use a subtle loading spinner`);
  }

  const mobileScreen = fs.readFileSync(path.join(root, 'mobile', 'app', 'reader.tsx'), 'utf8');
  assert.match(mobileScreen, /const isResolvingBook =/);
  assert.match(mobileScreen, /\(isControlsVisible \|\| isResolvingBook\) && \(/);
  assert.match(mobileScreen, /Opening book\.\.\./);
  assert.doesNotMatch(mobileScreen, /Preparing document reader\.\.\./);
});
