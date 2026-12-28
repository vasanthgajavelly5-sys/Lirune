const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
const Utils = require('../../js/utils');

const ROOT = path.resolve(__dirname, '../..');

function withMockDocument(fn) {
  const prev = globalThis.document;
  globalThis.document = {
    createElement() {
      let raw = '';
      return {
        set textContent(v) { raw = String(v ?? ''); },
        get textContent() { return raw; },
        get innerHTML() {
          return raw
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        },
      };
    },
  };
  return Promise.resolve().then(fn).finally(() => {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  });
}
function loadStructuredAdapterClass() {
  const docAdapterSrc = fs.readFileSync(path.join(ROOT, 'js/reader/documentAdapter.js'), 'utf8');
  const flowAdapterSrc = fs.readFileSync(path.join(ROOT, 'js/reader/flowAdapters.js'), 'utf8');
  const expansionSrc = fs.readFileSync(path.join(ROOT, 'js/reader/expansionAdapters.js'), 'utf8');

  const factory = new Function('DOMParser', 'XMLSerializer', 'Utils', 'FormatRegistry', 'ReaderUtils', 'window', 'document', `
    ${docAdapterSrc}
    ${flowAdapterSrc}
    ${expansionSrc}
    return { DocumentAdapter, StructuredAdapter: ExpansionAdapters.JsonAdapter };
  `);

  return factory(DOMParser, XMLSerializer, Utils, {}, {}, {}, globalThis.document || {});
}

test('Welcome screen hides empty-state search box on desktop library', () => {
  const libraryCss = fs.readFileSync(path.join(ROOT, 'css/library.css'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js/library.js'), 'utf8');

  assert.match(libraryCss, /\.library-search-row/, 'Expected library-search-row styling');
  assert.ok(
    libraryCss.includes('#lib-content.is-empty-library .library-search-row'),
    'Empty library class must hide search row on welcome screen'
  );
  assert.ok(
    libraryJs.includes("libContent.classList.add('is-empty-library')")
    && libraryJs.includes("libContent.classList.remove('is-empty-library')"),
    'renderLibraryUI must add/remove is-empty-library class'
  );
});

test('Import queue supports two-option Cancel flow with rollback on Cancel entirely', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const queueJs = fs.readFileSync(path.join(ROOT, 'js/library/backgroundQueue.js'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js/library.js'), 'utf8');

  assert.ok(indexHtml.includes('id="cancel-import-queue-btn"'), 'Cancel button must exist in import queue footer');
  assert.ok(indexHtml.includes('id="import-stop-keep-btn"'), 'Stop & load only imported option must exist');
  assert.ok(indexHtml.includes('id="import-cancel-all-btn"'), 'Cancel entirely option must exist');
  assert.ok(queueJs.includes("'cancelled'"), 'Queue must support cancelled item badge status');
  assert.ok(libraryJs.includes('createImportBatchController'), 'Desktop library must use shared batch cancel/rollback controller');
  assert.ok(libraryJs.includes("mode === 'cancel-all'"), 'Controller must roll back newly imported books when cancel-all is chosen');
});

test('StructuredAdapter JSON builds page-card HTML compatible with DocumentAdapter.sanitizeHtml and escapes XSS', async () => {
  await withMockDocument(async () => {
    const { DocumentAdapter, StructuredAdapter } = loadStructuredAdapterClass();
    assert.equal(typeof StructuredAdapter, 'function', 'Expected json StructuredAdapter to be registered');

    const payload = JSON.stringify({
      name: '<script>alert(1)</script>Lirune',
      closeScript: '</script><img src=x onerror=alert(1)>',
      quotes: 'double "quote" and single \'apostrophe\' and \\backslash\\',
      braces: '{ nested: [1, 2] }',
      unicode: '日本語 📚 — café',
      multiline: 'line1\nline2\r\nline3',
      version: 6.1,
      active: true,
      notes: null,
      items: ['a', { nested: [1, false, null] }],
    });
    const adapter = new StructuredAdapter(
      {},
      { id: 'json-1', format: 'json', title: 'Sample JSON', fileData: new TextEncoder().encode(payload) }
    );
    const sections = await adapter.buildSections();

    assert.equal(sections.length, 1);
    assert.ok(sections[0].html.includes('doc-page-card json-page-card'), 'JSON section must render inside .doc-page-card.json-page-card');
    assert.ok(sections[0].html.includes('doc-page-footer'), 'JSON section must include .doc-page-footer');
    assert.ok(!sections[0].html.includes('<button'), 'JSON section HTML must not rely on forbidden <button> tags that sanitizeHtml strips');

    const sanitized = DocumentAdapter.sanitizeHtml(sections[0].html);
    assert.ok(sanitized.includes('doc-page-card'), 'sanitizeHtml must preserve page card wrapper');
    assert.ok(sanitized.includes('json-tree'), 'sanitizeHtml must preserve json-tree container');
    assert.ok(sanitized.includes('data-json-path='), 'sanitizeHtml must preserve data-json-path attributes for path selection');
    assert.ok(!sanitized.includes('<script'), 'Untrusted JSON script strings must stay safely escaped');
    assert.ok(!sanitized.includes('<img'), 'Untrusted </script><img ...> strings must stay escaped text');
    assert.ok(sanitized.includes('café'), 'Unicode JSON content must be preserved');

    // Large nested JSON (>2,000 keys) must cap node expansion safely without hanging
    const largeObj = {};
    for (let i = 0; i < 2500; i++) largeObj[`k${i}`] = i;
    const largeAdapter = new StructuredAdapter(
      {},
      { id: 'json-large', format: 'json', title: 'Large JSON', fileData: new TextEncoder().encode(JSON.stringify(largeObj)) }
    );
    const largeSections = await largeAdapter.buildSections();
    assert.ok(largeSections[0].html.includes('Remaining items omitted for performance.'), 'Large JSON must honor 2000-node budget cap');

    // Malformed / invalid JSON must fall back safely without throwing
    const badJson = '{ "broken": </script><script>alert(1)</script>';
    const badAdapter = new StructuredAdapter(
      {},
      { id: 'json-bad', format: 'json', title: 'Bad JSON', fileData: new TextEncoder().encode(badJson) }
    );
    const badSections = await badAdapter.buildSections();
    assert.ok(badSections[0].html.includes('expansion-code'), 'Malformed JSON should fall back to code view');
    const cleanBad = DocumentAdapter.sanitizeHtml(badSections[0].html);
    assert.ok(!cleanBad.includes('<script'), 'Malformed JSON fallback must escape script tags');
  });
});

test('LibraryBackgroundQueue runtime handles stop-keep and cancel-all transitions cleanly', async () => {
  await withMockDocument(async () => {
    const queueSrc = fs.readFileSync(path.join(ROOT, 'js/library/backgroundQueue.js'), 'utf8');
    const makeEl = () => {
      const listeners = {};
      return {
        hidden: false,
        disabled: false,
        innerHTML: '',
        textContent: '',
        style: {},
        dataset: {},
        listeners,
        classList: { toggle() {}, add() {}, remove() {} },
        addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      };
    };
    const elements = {
      'import-queue-pill': makeEl(),
      'import-queue-text': makeEl(),
      'import-queue-modal': makeEl(),
      'import-queue-list': makeEl(),
      'cancel-import-queue-btn': makeEl(),
      'import-queue-cancel-choices': makeEl(),
      'import-stop-keep-btn': makeEl(),
      'import-cancel-all-btn': makeEl(),
      'import-continue-btn': makeEl(),
      'queue-filter-all': makeEl(),
      'queue-filter-imported': makeEl(),
    };
    const fakeDoc = {
      getElementById: (id) => elements[id] || null,
      createElement: globalThis.document.createElement,
    };
    const Queue = new Function('document', 'Utils', `${queueSrc}; return LibraryBackgroundQueue;`)(fakeDoc, Utils);
    Queue.init();

    const modes = [];
    let items = [];
    Queue.setCancelHandler(async (mode) => {
      modes.push(mode);
      Queue.markCancelled(items.map((item) => item.id), mode === 'cancel-all');
    });

    items = Queue.enqueue([
      { name: 'One.epub', size: 100 },
      { name: 'Two.epub', size: 200 },
    ]);
    Queue.setStatus(items[0].id, 'completed');
    assert.ok(elements['import-queue-list'].innerHTML.includes('One.epub'));
    assert.ok(elements['import-queue-list'].innerHTML.includes('Queued'));
    assert.ok(elements['import-queue-list'].innerHTML.includes('Successfully Imported'));

    elements['queue-filter-imported'].listeners.click[0]();
    assert.ok(elements['import-queue-list'].innerHTML.includes('One.epub'));
    assert.ok(!elements['import-queue-list'].innerHTML.includes('Two.epub'), 'Successfully Imported filter must show only completed imports');
    elements['queue-filter-all'].listeners.click[0]();

    await elements['import-stop-keep-btn'].listeners.click[0]();
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(modes, ['stop-keep']);
    assert.equal(items[0].status, 'completed', 'stop-keep must preserve already-completed items');
    assert.equal(items[1].status, 'cancelled', 'stop-keep must cancel remaining pending items');
    assert.ok(elements['import-queue-list'].innerHTML.includes('Cancelled'));

    await elements['import-cancel-all-btn'].listeners.click[0]();
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(modes, ['stop-keep', 'cancel-all']);
    assert.equal(items[0].status, 'cancelled', 'cancel-all must mark entire batch cancelled after rollback');
    assert.equal(items[1].status, 'cancelled');
  });
});

test('Desktop About page keeps single metadata entries, links to website/privacy, and omits bulky notices block', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const settingsJs = fs.readFileSync(path.join(ROOT, 'js', 'settingsUI.js'), 'utf8');
  const cssComp = fs.readFileSync(path.join(ROOT, 'css', 'components.css'), 'utf8');

  const aboutMatch = indexHtml.match(/<section class="settings-group about-card"[\s\S]*?<\/section>/);
  assert.ok(aboutMatch, 'About card section must exist');
  const aboutHtml = aboutMatch[0];

  assert.equal((aboutHtml.match(/Lirune Reader<\/div>/g) || []).length, 1);
  assert.equal((aboutHtml.match(/Vasanth Gajavelly/g) || []).length, 1);
  assert.equal((aboutHtml.match(/id="about-version"/g) || []).length, 1);
  assert.equal((aboutHtml.match(/https:\/\/buymeacoffee\.com\/vasanthgajavelly/g) || []).length, 1);
  const isAllowedLiruneUrl = (raw, expectedPath) => {
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' && !u.username && !u.password && u.hostname === 'lirune-reader.web.app' && u.pathname === expectedPath;
    } catch {
      return false;
    }
  };
  const hrefs = [...aboutHtml.matchAll(/href="(https:\/\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.some((raw) => isAllowedLiruneUrl(raw, '/')));
  assert.ok(hrefs.some((raw) => isAllowedLiruneUrl(raw, '/privacy')));
  assert.equal(isAllowedLiruneUrl('https://evil.com/https://lirune-reader.web.app', '/'), false);
  assert.equal(isAllowedLiruneUrl('https://lirune-reader.web.app.evil.com/privacy', '/privacy'), false);
  assert.equal(isAllowedLiruneUrl('https://user:pass@lirune-reader.web.app/', '/'), false);
  assert.equal(isAllowedLiruneUrl('http://lirune-reader.web.app/', '/'), false);
  assert.equal(isAllowedLiruneUrl('javascript:alert(1)', '/'), false);
  assert.ok(aboutHtml.includes('GNU GPL v3.0'));
  assert.ok(indexHtml.includes('About Lirune Reader'));
  assert.ok(indexHtml.includes('What you can do'));
  assert.ok(indexHtml.includes('Designed for reading'));
  assert.ok(indexHtml.includes('Supported platforms'));
  assert.ok(indexHtml.includes('Useful links'));
  assert.doesNotMatch(indexHtml, /open-legal-notices-btn|legal-notices-modal/);
  assert.doesNotMatch(settingsJs, /openLegalNoticesModal/);
  assert.match(cssComp, /\.btn-secondary\s*\{/, '.btn-secondary must define explicit border and background styling');
});

test('Desktop Direct Open reads source files without persisting into managed library database', () => {
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js', 'library.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const readerCtrl = fs.readFileSync(path.join(ROOT, 'js', 'reader', 'readerController.js'), 'utf8');
  assert.ok(libraryJs.includes('isDirectOpen: true'));
  assert.ok(appJs.includes('openDirectReader'));
  assert.ok(readerCtrl.includes('currentRecord?.isDirectOpen'));
});

test('Desktop Library applies fading accent divider only under Continue Reading and My Library headings', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const libraryCss = fs.readFileSync(path.join(ROOT, 'css', 'library.css'), 'utf8');
  const matches = indexHtml.match(/class="[^"]*\blibrary-heading-divider\b[^"]*"/g) || [];
  assert.equal(matches.length, 2, 'Exactly two library headings may carry .library-heading-divider');
  assert.match(indexHtml, /<div class="continue-label library-heading-divider">Continue Reading<\/div>/);
  assert.match(indexHtml, /<div id="lib-header" class="library-heading-divider">/);
  assert.match(libraryCss, /\.library-heading-divider::after\s*\{[\s\S]*linear-gradient\([\s\S]*var\(--accent-text\)/);
  assert.doesNotMatch(indexHtml, /Recently Added[^<]*library-heading-divider|Collections[^<]*library-heading-divider|Offline Dictionaries[^<]*library-heading-divider/);
});

test('Desktop emergency UI fixes: distinct archive icon, list view thumbnail cleanliness, and synced theme transition', () => {
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js', 'library.js'), 'utf8');
  const libraryCss = fs.readFileSync(path.join(ROOT, 'css', 'library.css'), 'utf8');
  const themesJs = fs.readFileSync(path.join(ROOT, 'js', 'themes.js'), 'utf8');

  assert.match(libraryJs, /createArchiveCard[\s\S]*?<rect x="2" y="4" width="20" height="5" rx="2"/, 'Archive cards must render distinct archive-box icon');
  assert.match(libraryCss, /#books-grid\.list-view\s+\.card-fallback-title\s*\{\s*display:\s*none;/, 'List View must hide fallback title text inside small thumbnail');
  assert.match(libraryCss, /#library-view\s*\{[\s\S]*?background-color:\s*var\(--bg-base\);/, '#library-view must own its theme background for synced transition');
  assert.match(themesJs, /classList\.add\('theme-transitioning'\)[\s\S]*?offsetWidth/, 'ThemeManager must flush style before toggling data-theme');
});

test('Desktop keeps greeting/controls pinned above scroll, keeps inline collection filter beside All, and falls back on ns0 OPF covers', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js', 'library.js'), 'utf8');

  const filterPos = indexHtml.indexOf('id="filter-select"');
  const collPos = indexHtml.indexOf('id="collection-select"');
  const sortPos = indexHtml.indexOf('id="sort-menu-wrap"');
  assert.ok(filterPos !== -1 && collPos !== -1 && sortPos !== -1, 'Library controls must contain filter, collection, and sort controls');
  assert.ok(filterPos < collPos && collPos < sortPos, 'Collection filter dropdown must sit beside All (#filter-select) before Sort');
  assert.ok(indexHtml.indexOf('class="library-search-row"') < indexHtml.indexOf('<main id="lib-content"'), 'Greeting and Library controls must stay pinned above #lib-content scroll');
  assert.doesNotMatch(indexHtml, /id="open-collections-btn"/, 'Desktop header must not include dedicated Collections view button');
  assert.doesNotMatch(indexHtml, /id="collections-view"/, 'Desktop must not mount dedicated #collections-view');
  assert.match(libraryJs, /function renderCollectionOptions\(/, 'Desktop must populate inline collection filter options');
  assert.match(libraryJs, /async function extractEpubFallbackCover\(/, 'Desktop must fall back to OPF manifest cover extraction when epub.js coverUrl() is null');
});

test('Desktop collection checklists use accessible label checkboxes and Utils.friendlyError strips internal stacks', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js', 'library.js'), 'utf8');
  const utilsJs = fs.readFileSync(path.join(ROOT, 'js', 'utils.js'), 'utf8');
  const Utils = new Function('document', 'window', 'module', `${utilsJs}; return Utils;`)(
    { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} },
    {},
    {}
  );

  assert.match(indexHtml, /id="add-to-collection-list"[^>]*role="group"/, 'Checklist container must use semantic group around label checkboxes');
  assert.match(libraryJs, /createElement\('label'\)[\s\S]*?add-to-collection-item/, 'Collection checklist rows must use semantic keyboard-focusable labels');
  assert.doesNotMatch(libraryJs, /class="add-to-collection-checkbox"[^>]*aria-hidden="true"/, 'Collection checkboxes must remain screen-reader accessible');
  assert.equal(Utils.friendlyError(new Error('TypeError: Cannot read C:\\secret\\file.epub'), 'Could not open file.'), 'Could not open file.');
  assert.equal(Utils.friendlyError(new Error('Unsupported file format.'), 'Fallback'), 'Unsupported file format.');
});

test('Windows warm-launch external open serializes requests, leaves Reader for archives, and cleans up on openDirectReader', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const libraryJs = fs.readFileSync(path.join(ROOT, 'js', 'library.js'), 'utf8');

  assert.match(appJs, /async function openDirectReader\(book\)[\s\S]*?ReadAloud\.stop\(\)[\s\S]*?unloadBookSettings/, 'openDirectReader must stop ReadAloud and unload previous per-book settings');
  assert.match(libraryJs, /isArchiveFilename\(fileName\)[\s\S]*?await App\.openLibrary\(\)/, 'Opening an external archive while Reader is active must return to Library before showing archive modal');
  assert.match(libraryJs, /let externalOpenQueue = Promise\.resolve\(\)/, 'External OS file opens must be serialized sequentially');
});

test('Android About icon omits circular orb padding and both platforms apply scroll-border shading', () => {
  const aboutTsx = fs.readFileSync(path.join(ROOT, 'mobile', 'app', '(tabs)', 'about.tsx'), 'utf8');
  const homeTsx = fs.readFileSync(path.join(ROOT, 'mobile', 'app', '(tabs)', 'index.tsx'), 'utf8');
  const collModalTsx = fs.readFileSync(path.join(ROOT, 'mobile', 'components', 'collections', 'CollectionBooksModal.tsx'), 'utf8');
  const libraryCss = fs.readFileSync(path.join(ROOT, 'css', 'library.css'), 'utf8');
  const componentsCss = fs.readFileSync(path.join(ROOT, 'css', 'components.css'), 'utf8');

  assert.doesNotMatch(aboutTsx, /\blogoOrb\b/, 'About screen must render app icon directly without circular orb wrapper');
  assert.doesNotMatch(homeTsx, /\binfoModalIconOrb\b/, 'Info modal must render app icon directly without padded orb wrapper');
  assert.match(homeTsx, /<ScrollEdgeFade[\s\S]*?fadingEdgeLength|fadingEdgeLength[\s\S]*?<ScrollEdgeFade/, 'Android Library must combine native fadingEdgeLength with ScrollEdgeFade shading');
  assert.match(collModalTsx, /<ScrollEdgeFade[\s\S]*?edge="bottom"/, 'CollectionBooksModal must shade top and bottom scroll borders');
  assert.match(libraryCss, /#lib-content:not\(\.is-empty-library\)::before[\s\S]*?position:\s*sticky;[\s\S]*?linear-gradient/, 'Windows Library must render sticky mist fade at scroll border');
  assert.match(componentsCss, /\.modal-body::before[\s\S]*?linear-gradient/, 'Windows scrollable modals must shade scroll borders');
});
