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

test('library places left-aligned greeting above balanced search row and My Library below continue reading', () => {
  const html = read('index.html');
  const libraryCss = read('css/library.css');
  assert.match(libraryCss, /\.lib-nav-right\s*\{[\s\S]*?margin-left:\s*auto;/);
  assert.match(libraryCss, /@media\s*\(max-width:\s*720px\)\s*\{[\s\S]*?\.logo-tagline\s*\{\s*display:\s*none;\s*\}/);
  assert.match(libraryCss, /\.library-greeting\s*\{[\s\S]*?text-align:\s*left;/);
  assert.match(libraryCss, /\.library-search-row\s*\{[\s\S]*?display:\s*flex;[\s\S]*?flex-wrap:\s*wrap;/);
  assert.match(libraryCss, /\.library-search-row \.custom-dropdown-trigger\s*\{[\s\S]*?height:\s*40px;[\s\S]*?min-width:\s*0;/);
  assert.match(libraryCss, /\.lib-controls\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
  assert.ok(html.includes('class="logo-tagline">A beautiful home for your books...</span>'));
  assert.ok(html.indexOf('id="add-book-btn"') < html.indexOf('id="view-toggle-btn"'));
  assert.ok(html.indexOf('id="library-greeting"') < html.indexOf('class="library-search-row"'));
  assert.ok(html.indexOf('id="lib-search-input"') < html.indexOf('class="lib-controls"'));
  assert.ok(html.indexOf('id="continue-section"') < html.indexOf('class="lib-title-group"'));
});

test('reader toolbar avoids center-to-right overlap across widths', () => {
  const readerCss = read('css/reader.css');
  assert.match(readerCss, /\.toolbar-center\s*\{[\s\S]*?flex:\s*1\s+1\s+0;[\s\S]*?overflow:\s*hidden;/);
  assert.match(readerCss, /@media\s*\(max-width:\s*1040px\)\s*\{[\s\S]*?\.toolbar-center\s*\{[\s\S]*?flex:\s*1\s+1\s+0;/);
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

test('desktop focus indicators stay integrated without offset outside boxes or inner wrapper outlines', () => {
  const baseCss = read('css/base.css');
  const designSystemCss = read('css/design-system.css');
  assert.match(baseCss, /\.glass-input input:focus-visible[\s\S]*?outline:\s*none\s*!important;\s*box-shadow:\s*none\s*!important;/);
  assert.doesNotMatch(designSystemCss, /outline:\s*2px solid var\(--accent\)\s*!important;\s*outline-offset:\s*3px/);
  assert.doesNotMatch(baseCss, /outline-offset:\s*[1-9]\d*px/);
});

test('desktop settings consolidates Read Aloud controls inside the Reading section', () => {
  const html = read('index.html');
  const settingsJs = read('js/settingsUI.js');
  assert.match(html, /data-section="reading"[\s\S]*?id="tts-settings-controls"[\s\S]*?<section class="full-settings-pane" data-section="library"/);
  assert.doesNotMatch(html, /data-section="tts"/);
  assert.doesNotMatch(settingsJs, /id:\s*'tts'/);
});

test('desktop application accent applies tokens to body, supports live input/change, and provides Apply button', () => {
  const html = read('index.html');
  const themesJs = read('js/themes.js');
  assert.match(html, /id="app-accent-hex"/);
  assert.match(html, /id="confirm-accent-btn"/);
  assert.match(themesJs, /\[document\.documentElement,\s*document\.body\]/);
  assert.match(themesJs, /document\.addEventListener\('change',\s*handleColorEvent\)/);
  assert.match(themesJs, /#confirm-accent-btn/);
});

test('desktop app theme pill includes Light, center PC System, and Dark options', () => {
  const html = read('index.html');
  const css = read('css/components.css');
  const themesJs = read('js/themes.js');
  assert.match(html, /data-theme-mode="light"[\s\S]*?data-theme-mode="system"[\s\S]*?data-theme-mode="dark"/);
  assert.match(css, /\.app-theme-switch\[data-state="system"\]\s+\.app-theme-thumb/);
  assert.match(themesJs, /function setAppThemeMode\(mode\)/);
  assert.match(themesJs, /getElementById\('fs-follow-system'\)/);
});

test('desktop settings consolidates Shortcuts and Storage & Data inside Accessibility section', () => {
  const html = read('index.html');
  const settingsJs = read('js/settingsUI.js');
  const panelsCss = read('css/panels.css');
  assert.match(html, /data-section="accessibility"[\s\S]*?id="shortcuts-list"[\s\S]*?id="storage-stats"[\s\S]*?<section class="full-settings-pane" data-section="about"/);
  assert.doesNotMatch(html, /data-section="shortcuts"/);
  assert.doesNotMatch(html, /data-section="storage"/);
  assert.doesNotMatch(settingsJs, /id:\s*'shortcuts'/);
  assert.doesNotMatch(settingsJs, /id:\s*'storage'/);
  assert.match(settingsJs, /id:\s*'system',\s*label:\s*'System default'/);
  assert.match(panelsCss, /\.accent-actions\s+\.reset-settings-btn[\s\S]*?width:\s*auto/);
});
