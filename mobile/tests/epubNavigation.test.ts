import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSpineTarget, findActiveTocIndex, parseSpineTarget } from '../services/epub/navigation.ts';

test('EPUB navigation preserves and decodes an internal fragment', () => {
  const target = createSpineTarget(3, '#chapter:one');

  assert.equal(target, 'spine:3:anchor:chapter%3Aone');
  assert.deepEqual(parseSpineTarget(target), { spineIndex: 3, anchor: 'chapter:one' });
});

test('EPUB navigation restores global continuous-scroll position without changing its meaning', () => {
  assert.deepEqual(parseSpineTarget('spine:4:scroll:1200'), { spineIndex: 4, scrollY: 1200 });
  assert.deepEqual(parseSpineTarget('spine:4:scroll:-10'), { spineIndex: 4, scrollY: 0 });
});

test('EPUB navigation rejects malformed chapter targets', () => {
  assert.equal(parseSpineTarget('spine:bad'), null);
  assert.equal(parseSpineTarget('page:3'), null);
});

test('findActiveTocIndex highlights only the matching chapter when spine index collides with TOC array index', () => {
  const toc = [
    { label: 'Front Page', href: 'spine:0' },
    { label: 'Intro Page', href: 'spine:1' },
    { label: 'Volume 1', href: 'spine:2' },
    { label: 'Chapter 1: Start', href: 'spine:3' },
    { label: 'Chapter 4: Money Printing Machine', href: 'spine:6' },
    { label: 'Chapter 5: Next', href: 'spine:7' },
    { label: 'Chapter 6: Frost Monarch Cultivation Method', href: 'spine:8' },
  ];

  // Spine 6 matched Chapter 4 explicitly; originalIndex 6 (Chapter 6) must NOT also match.
  assert.equal(findActiveTocIndex(toc, 'spine:6', 'Chapter 4: Money Printing Machine'), 4);

  // Exact label beats prefix match ("Chapter 1" vs "Chapter 10").
  const numberedToc = [
    { label: 'Chapter 1', href: 'ch1.xhtml' },
    { label: 'Chapter 4', href: 'ch4.xhtml' },
    { label: 'Chapter 10', href: 'ch10.xhtml' },
    { label: 'Chapter 400: Milestone', href: 'ch400.xhtml' },
  ];
  assert.equal(findActiveTocIndex(numberedToc, undefined, 'Chapter 10'), 2);
  assert.equal(findActiveTocIndex(numberedToc, undefined, 'Chapter 400'), 3);

  // Scroll Engine v2 loc:v2:ch:N locator resolves active chapter index cleanly (Ch 400 -> 399).
  const scrollToc = Array.from({ length: 500 }, (_, i) => ({
    label: `Chapter ${i + 1}`,
    href: `spine:${i}`,
  }));
  assert.equal(findActiveTocIndex(scrollToc, 'loc:v2:ch:399:bk:5:off:0:p:0.2500', 'Chapter 400'), 399);
});

test('ChapterSheet scrolls FlatList to the active TOC entry on open', async () => {
  const fs = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const sheetPath = fileURLToPath(new URL('../components/reader/ChapterSheet.tsx', import.meta.url).href);
  const src = fs.readFileSync(sheetPath, 'utf8');
  assert.match(src, /scrollToIndex\(\{\s*index:\s*visibleActiveIndex,\s*viewPosition:\s*0\.3/s);
  assert.match(src, /onScrollToIndexFailed=\{handleScrollToIndexFailed\}/);
  assert.match(src, /if\s*\(!visible\)\s*\{[\s\S]*?setSearchQuery\(''\)/);
  assert.match(src, /<KeyboardAvoidingView[\s\S]*?behavior=\{Platform\.OS === 'ios' \? 'padding' : 'height'\}/);
  assert.match(src, /keyboardShouldPersistTaps="handled"/);
});
