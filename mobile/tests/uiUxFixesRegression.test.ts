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

test('Mobile JSON StructuredTextParser handles special chars, large trees, and invalid JSON safely', () => {
  const trickyRaw = JSON.stringify({
    scriptBreak: '</script><img src=x onerror=alert(1)>',
    quotes: '"double" and \'single\' and \\slash\\',
    braces: '{a:[1,2]}',
    unicode: '日本語 📚 café',
    multiline: 'a\nb\rc',
    nothing: null,
    arr: [1, { deep: [true, null] }],
  });
  const tricky = StructuredTextParser.parseJson(trickyRaw, 'Tricky', 'tree');
  assert.ok(!tricky.html.includes('</script>'), 'JSON strings containing </script> must remain escaped');
  assert.ok(!tricky.html.includes('<img '), 'Embedded HTML inside JSON values must remain escaped');
  assert.ok(tricky.html.includes('café'), 'Unicode must be preserved');

  const bigObj: Record<string, number> = {};
  for (let i = 0; i < 2300; i++) bigObj[`k${i}`] = i;
  const big = StructuredTextParser.parseJson(JSON.stringify(bigObj), 'Big', 'tree');
  assert.ok(big.html.includes('Remaining items omitted for performance.'), 'Large JSON must enforce 2000-node budget');

  const invalid = StructuredTextParser.parseJson('{ invalid: </script><script>alert(1)</script>', 'Broken', 'tree');
  assert.ok(invalid.html.includes('lirune-code-view is-json'), 'Invalid JSON falls back safely to code view');
  assert.ok(!invalid.html.includes('<script>'), 'Invalid JSON code fallback escapes scripts');
});

test('StructuredTextReaderView postMessage host bridge rejects malformed, oversized, and untrusted payloads', () => {
  const structuredView = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/StructuredTextReaderView.tsx'), 'utf8');
  const match = structuredView.match(/function handleJsonHostMessage\(event\) \{[\s\S]*?\n    \}/);
  assert.ok(match, 'Expected handleJsonHostMessage in StructuredTextReaderView.tsx');

  const calls: string[] = [];
  const fakeNodes = [{ open: false }, { open: false }];
  const fakeDoc = {
    querySelectorAll: () => fakeNodes,
    querySelector: () => fakeNodes[0],
  };
  const fakeWin = { location: { origin: 'null' } };
  const handler = new Function('applyJsonFilter', 'document', 'window', `${match[0]}; return handleJsonHostMessage;`)(
    (q: unknown) => calls.push(String(q)),
    fakeDoc,
    fakeWin
  );

  // Reject hostile / malformed events
  handler(null);
  handler({ data: 123 });
  handler({ data: 'not json{' });
  handler({ data: 'x'.repeat(5000) });
  handler({ data: JSON.stringify(['array']) });
  handler({ data: JSON.stringify({ type: 'jsonFilter', query: { bad: true } }) });
  handler({ data: JSON.stringify({ type: 'eval', code: 'alert(1)' }) });
  handler({ data: JSON.stringify({ type: 'jsonFilter', query: 'ok' }), source: {}, origin: 'https://evil.example' });
  assert.equal(calls.length, 0, 'Malformed, oversized, cross-origin, and unknown-type messages must be ignored');

  // Accept valid allowlisted messages and cap filter length at 256
  handler({ data: JSON.stringify({ type: 'jsonFilter', query: 'a'.repeat(400) }) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].length, 256);

  handler({ data: JSON.stringify({ type: 'jsonExpandAll' }) });
  assert.equal(fakeNodes[1].open, true);
  handler({ data: JSON.stringify({ type: 'jsonCollapseAll' }) });
  assert.equal(fakeNodes[0].open, true);
  assert.equal(fakeNodes[1].open, false);
});

test('Mobile welcome screen hides search input when library is empty and import store supports two cancel modes', () => {
  const libraryScreen = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx'), 'utf8');
  const queueStore = fs.readFileSync(path.join(MOBILE_ROOT, 'state/importQueueStore.ts'), 'utf8');
  const queuePill = fs.readFileSync(path.join(MOBILE_ROOT, 'components/ImportQueuePill.tsx'), 'utf8');
  const structuredView = fs.readFileSync(path.join(MOBILE_ROOT, 'components/reader/StructuredTextReaderView.tsx'), 'utf8');

  assert.ok(libraryScreen.includes('{books.length > 0 && ('), 'Mobile library screen must gate search bar on books.length > 0');
  assert.ok(queueStore.includes("cancelQueueBatch: (mode: 'stop-keep' | 'cancel-all') => Promise<void>"), 'Store must expose two-mode cancelQueueBatch');
  assert.match(queuePill, /Stop &(?:amp;)? load only imported/, 'Mobile import queue UI must expose Stop & load only imported');
  assert.ok(queuePill.includes('Cancel entirely'), 'Mobile import queue UI must expose Cancel entirely');
  assert.ok(structuredView.includes('(book.format || \'\').trim()'), 'StructuredTextReaderView must honor book.format so JSON files never fall back to XML');
});

test('Bottom navigation renders floating gliding pill while preserving exact 4 Lirune icons and routes', () => {
  const bottomBar = fs.readFileSync(path.join(MOBILE_ROOT, 'components/navigation/LiruneBottomTabBar.tsx'), 'utf8');
  const reducedMotionHook = fs.readFileSync(path.join(MOBILE_ROOT, 'hooks/useReducedMotion.ts'), 'utf8');

  assert.match(reducedMotionHook, /isReduceMotionEnabled/);
  assert.match(reducedMotionHook, /reduceMotionChanged/);

  // Preserves exact 4 destinations & artwork icons
  assert.match(bottomBar, /id:\s*'library'[\s\S]*?icon:\s*'book-outline'[\s\S]*?activeIcon:\s*'book'/);
  assert.match(bottomBar, /id:\s*'folders'[\s\S]*?icon:\s*'folder-outline'[\s\S]*?activeIcon:\s*'folder'/);
  assert.match(bottomBar, /id:\s*'collections'[\s\S]*?icon:\s*'albums-outline'[\s\S]*?activeIcon:\s*'albums'/);
  assert.match(bottomBar, /id:\s*'settings'[\s\S]*?icon:\s*'settings-outline'[\s\S]*?activeIcon:\s*'settings'/);

  // Floating capsule, safe area insets, UI-thread Reanimated glide, reduced motion, no tutorial overlays
  assert.match(bottomBar, /borderRadius:\s*999/);
  assert.match(bottomBar, /Math\.max\(insets\.bottom,\s*10\)/);
  assert.match(bottomBar, /from 'react-native-reanimated'/);
  assert.match(bottomBar, /useSharedValue/);
  assert.match(bottomBar, /useAnimatedStyle/);
  assert.match(bottomBar, /requestAnimationFrame/);
  assert.match(bottomBar, /useReducedMotion\(\)/);
  assert.match(bottomBar, /accessibilityRole="tablist"/);
  assert.match(bottomBar, /accessibilityState=\{\{\s*selected:\s*isActive\s*\}\}/);
  assert.doesNotMatch(bottomBar, /Tap Pill Guide/i);
});

test('Library header shows Lirune brand title, removes offline shelf card, and category pills use Reanimated glide', () => {
  const emptyState = fs.readFileSync(path.join(MOBILE_ROOT, 'components/EmptyState.tsx'), 'utf8');
  const categoryPills = fs.readFileSync(path.join(MOBILE_ROOT, 'components/LibraryCategoryPills.tsx'), 'utf8');
  const libraryScreen = fs.readFileSync(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx'), 'utf8');

  assert.doesNotMatch(emptyState, /A quiet, offline shelf/);
  assert.match(emptyState, /Your Library is Empty/);
  assert.match(emptyState, /Import File/);
  assert.match(emptyState, /How Lirune Works/);

  const navIdx = libraryScreen.indexOf('<LiruneNavButton />');
  const brandMatch = /<View style=\{styles\.headerLeft\}>[\s\S]*?<LiruneNavButton \/>[\s\S]*?Lirune[\s\S]*?accessibilityLabel="Import book"/.test(libraryScreen);
  assert.ok(navIdx > 0 && brandMatch, 'Lirune title must sit in headerLeft before Import button');

  assert.match(libraryScreen, /styles\.filterSortRow[\s\S]*?<LibraryCategoryPills[\s\S]*?styles\.inlineSortButton/);
  assert.match(categoryPills, /height:\s*3[02]/);
  assert.match(categoryPills, /flex:\s*1/);
  assert.match(categoryPills, /from 'react-native-reanimated'/);
  assert.match(categoryPills, /useSharedValue/);
  assert.match(categoryPills, /useAnimatedStyle/);
  assert.match(categoryPills, /requestAnimationFrame/);
  assert.match(categoryPills, /useReducedMotion\(\)/);
  assert.match(categoryPills, /borderRadius:\s*999/);
  assert.match(categoryPills, /accessibilityRole="tablist"/);
  assert.match(categoryPills, /accessibilityState=\{\{\s*selected:\s*isSelected\s*\}\}/);
  assert.match(categoryPills, /chip\.count === 1 \? 'book' : 'books'/);
  assert.match(categoryPills, /pendingRevertTimerRef/);
  const timingCalls = categoryPills.match(/translateX\.value\s*=\s*withTiming/g) || [];
  assert.equal(timingCalls.length, 1, 'Category pill glide animation must trigger from one effect path per press');
});
