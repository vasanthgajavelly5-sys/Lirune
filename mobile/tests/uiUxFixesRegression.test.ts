import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { StructuredTextParser } from '../services/structured/StructuredTextParser.ts';

const MOBILE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Mobile JSON StructuredTextParser renders interactive page-card layout and escapes XSS', () => {
  const raw = JSON.stringify({
    title: '<script>alert(1)</script>Config',
    count: 42,
    enabled: true,
    empty: null,
  });

  const treeResult = StructuredTextParser.parseJson(raw, 'Sample', 'tree');
  assert.equal(treeResult.format, 'json');
  assert.ok(treeResult.html.includes('class="json-page-card"'), 'JSON tree must wrap in .json-page-card');
  assert.ok(treeResult.html.includes('id="json-active-path"'), 'JSON page card must include active path indicator');
  assert.ok(treeResult.html.includes('class="json-page-footer"'), 'JSON page card must include page footer');
  assert.ok(treeResult.html.includes('data-path="$/title"'), 'Leaf nodes must carry JSONPath metadata');
  assert.ok(!treeResult.html.includes('json-copy-path'), 'Should not spam per-row Copy path buttons');
  assert.ok(!treeResult.html.includes('<script>alert(1)'), 'Untrusted JSON strings must remain HTML-escaped');

  const prettyResult = StructuredTextParser.parseJson(raw, 'Sample', 'pretty');
  assert.ok(prettyResult.html.includes('class="json-page-card"'), 'Pretty JSON view must also use page card');
  assert.ok(prettyResult.html.includes('lirune-code-view is-json'), 'Pretty JSON view must include code lines');

  const minResult = StructuredTextParser.parseJson(raw, 'Sample', true);
  assert.ok(minResult.html.includes('Minified'), 'Boolean minified backward-compatible argument must render minified page card');
});

test('Mobile welcome screen hides search input when library is empty and import store supports two cancel modes', () => {
  const libraryScreen = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx'), 'utf8');
  const queueStore = fs.readFileSync(path.join(MOBILE_ROOT, 'state/importQueueStore.ts'), 'utf8');
  const queuePill = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ImportQueuePill.tsx'), 'utf8');

  assert.ok(libraryScreen.includes('{books.length > 0 && ('), 'Mobile library screen must gate search bar on books.length > 0');
  assert.ok(queueStore.includes("cancelQueueBatch: (mode: 'stop-keep' | 'cancel-all') => Promise<void>"), 'Store must expose two-mode cancelQueueBatch');
  assert.match(queuePill, /Stop &(?:amp;)? load only imported/, 'Mobile import queue UI must expose Stop & load only imported');
  assert.ok(queuePill.includes('Cancel entirely'), 'Mobile import queue UI must expose Cancel entirely');
});
