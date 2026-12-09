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
      version: 6.1,
      active: true,
      notes: null,
      items: ['a', 'b'],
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
  });
});
