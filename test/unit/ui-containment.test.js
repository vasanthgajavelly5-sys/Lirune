const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('desktop note modal places quote and textarea in a scrollable modal-body above footer', () => {
  const html = read('index.html');
  const noteModalMatch = html.match(/id="note-modal"[\s\S]*?<\/div>\s*<\/div>/);
  assert.ok(noteModalMatch, 'Expected #note-modal markup in index.html');
  const block = noteModalMatch[0];
  assert.ok(block.includes('class="modal-body note-modal-body"'), 'Expected scrollable .note-modal-body wrapper inside #note-modal');
  assert.ok(block.indexOf('class="modal-body note-modal-body"') < block.indexOf('id="note-selected-text"'));
  assert.ok(block.indexOf('id="note-textarea"') < block.indexOf('class="modal-footer"'));

  const panelsCss = read('css/panels.css');
  assert.match(panelsCss, /\.note-modal-body\s*\{[\s\S]*?display:\s*flex;[\s\S]*?flex-direction:\s*column;/);
  assert.match(panelsCss, /\.note-quote\s*\{[\s\S]*?max-height:\s*160px;[\s\S]*?overflow-y:\s*auto;/);
  assert.match(panelsCss, /#note-textarea\s*\{[\s\S]*?box-sizing:\s*border-box;[\s\S]*?width:\s*100%;/);
});

test('library top navbar right-aligns actions and wraps controls at narrow widths', () => {
  const libraryCss = read('css/library.css');
  assert.match(libraryCss, /\.lib-nav-right\s*\{[\s\S]*?margin-left:\s*auto;/);
  assert.match(libraryCss, /@media\s*\(max-width:\s*720px\)\s*\{[\s\S]*?\.logo-tagline\s*\{\s*display:\s*none;\s*\}/);
  assert.match(libraryCss, /#lib-header\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
  assert.match(libraryCss, /\.lib-controls\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
});

test('reader toolbar avoids center-to-right overlap below 1040px', () => {
  const readerCss = read('css/reader.css');
  assert.match(readerCss, /@media\s*\(max-width:\s*1040px\)\s*\{[\s\S]*?\.toolbar-center\s*\{[\s\S]*?position:\s*static;/);
  assert.match(readerCss, /@media\s*\(max-width:\s*780px\)\s*\{[\s\S]*?\.toolbar-center\s*\{\s*display:\s*none;\s*\}/);
});

test('modals, settings tabs, book details, and annotations actions support scrolling and wrapping', () => {
  const componentsCss = read('css/components.css');
  const panelsCss = read('css/panels.css');
  assert.match(componentsCss, /\.modal-box\s*\{[\s\S]*?box-sizing:\s*border-box;/);
  assert.match(componentsCss, /\.modal-footer\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
  assert.match(panelsCss, /\.full-settings-nav\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
  assert.match(panelsCss, /\.book-details-layout\s*\{[\s\S]*?overflow-y:\s*auto;/);
  assert.match(panelsCss, /\.ann-item:focus-within\s+\.ann-actions\s*\{\s*opacity:\s*1;\s*\}/);
  assert.match(panelsCss, /@media\s*\(hover:\s*none\)\s*\{\s*\.ann-actions\s*\{\s*opacity:\s*1;\s*\}\s*\}/);
});
